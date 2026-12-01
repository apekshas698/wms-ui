import { expect, test } from '@playwright/test'
import { Api, loginUI } from './helpers'

test('auditor dashboard matches live warehouse state and shows 7-day history', async ({ page }) => {
  const auditor = await Api.as('auditor')
  try {
    const { summary } = await auditor.map()
    await loginUI(page, 'auditor')
    await page.getByRole('tab', { name: 'Dashboard' }).click()

    await expect(page.getByTestId('stat-occupied')).toHaveText(String(summary.occupied))
    await expect(page.getByTestId('stat-free')).toHaveText(String(summary.free))
    await expect(page.getByTestId('history-chart').locator('.recharts-bar-rectangle').first()).toBeVisible()
    await expect(page.getByTestId('history-definition')).toContainText('end of that day')

    // Table view of the chart: 7 days, today's row equals the live map.
    await page.getByRole('tab', { name: 'Table' }).click()
    const rows = page.getByTestId('history-table').locator('tbody tr')
    await expect(rows).toHaveCount(7)
    await expect(rows.last()).toContainText('Today')
    await expect(rows.last().locator('td').nth(1)).toHaveText(String(summary.occupied))
    await expect(rows.last().locator('td').nth(2)).toHaveText(String(summary.free))

    // Pallet inspection table lists every pallet in stock.
    await expect(page.getByTestId('pallet-table').locator('tbody tr')).toHaveCount(Math.max(summary.occupied, 1))
  } finally {
    await auditor.dispose()
  }
})

test('shuttle page shows identifier, status and battery from the database', async ({ page }) => {
  const technician = await Api.as('technician')
  try {
    const shuttle = await (await technician.raw.get('/api/shuttle/')).json()
    await loginUI(page, 'technician')
    await page.getByRole('tab', { name: 'Shuttle' }).click()
    await expect(page.getByTestId('shuttle-id')).toHaveText(shuttle.identifier)
    await expect(page.getByTestId('shuttle-status')).toHaveText(shuttle.status.toUpperCase())
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${shuttle.battery_percent}%`)
  } finally {
    await technician.dispose()
  }
})
