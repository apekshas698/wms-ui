import { expect, test } from '@playwright/test'
import { Api, loginUI } from './helpers'

test('changes made in another session appear on the map within 5 seconds', async ({ page }) => {
  const technician = await Api.as('technician')
  try {
    const [target] = await technician.freeLocations()
    await loginUI(page, 'auditor') // a separate, read-only session
    const cell = page.getByTestId(`cell-${target}`)
    await expect(cell).toHaveAttribute('data-state', 'free')

    const res = await technician.load(target)
    expect(res.status()).toBe(201)
    const pallet = (await res.json()).pallet
    await expect(cell).toHaveAttribute('data-state', 'occupied', { timeout: 5000 })
    await expect(page.getByTestId(`cell-${target}-status`)).toHaveText(pallet.pallet_number)

    const unload = await technician.raw.post('/api/operations/unload/', { data: { location: target, pallet_id: pallet.id } })
    expect(unload.status()).toBe(200)
    await expect(cell).toHaveAttribute('data-state', 'free', { timeout: 5000 })
  } finally {
    await technician.cleanupE2EPallets()
    await technician.dispose()
  }
})
