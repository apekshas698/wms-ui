import { expect, test } from '@playwright/test'
import { Api, loginUI, uniqueId } from './helpers'

let admin: Api

test.beforeAll(async () => {
  admin = await Api.as('admin')
})
test.afterEach(async () => {
  await admin.cleanupE2EPallets()
})
test.afterAll(async () => {
  await admin.dispose()
})

async function chooseLocation(page: import('@playwright/test').Page, code: string) {
  await page.getByRole('combobox', { name: /Destination location/ }).click()
  await page.getByRole('option', { name: code, exact: true }).click()
}

test('technician loads a pallet, inspects it, then unloads it', async ({ page }) => {
  const [target] = await admin.freeLocations()
  const before = (await admin.map()).summary
  const palletNumber = uniqueId()

  await loginUI(page, 'technician')
  await expect(page.getByTestId(`cell-${target}`)).toHaveAttribute('data-state', 'free')

  // Load through the dialog.
  await page.getByTestId('open-load').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pallet number').fill(palletNumber.toLowerCase()) // API normalises case
  await dialog.getByLabel('Barcode').fill(palletNumber)
  await dialog.getByLabel('Item / product name').fill('Playwright widgets')
  await dialog.getByLabel('Quantity').fill('42')
  await chooseLocation(page, target)
  await dialog.getByRole('button', { name: 'Load pallet' }).click()

  await expect(page.getByTestId('toast')).toContainText(`Pallet ${palletNumber} stored at ${target}`)
  await expect(dialog).toBeHidden()
  const cell = page.getByTestId(`cell-${target}`)
  await expect(cell).toHaveAttribute('data-state', 'occupied')
  await expect(page.getByTestId(`cell-${target}-status`)).toHaveText(palletNumber) // not colour-only
  await expect(page.getByTestId('summary-occupied')).toHaveText(String(before.occupied + 1))

  // Persisted server-side, with normalised values.
  const stored = await admin.cell(target)
  expect(stored.pallet).toMatchObject({ pallet_number: palletNumber, product_name: 'Playwright widgets', quantity: 42 })

  // Details panel for the selected (occupied) location.
  await cell.click()
  const details = page.getByTestId('pallet-details')
  await expect(details.getByTestId('details-state')).toHaveText('Occupied')
  await expect(details.getByTestId('detail-pallet-number')).toHaveText(palletNumber)
  await expect(details.getByTestId('detail-product')).toHaveText('Playwright widgets')
  await expect(details.getByTestId('detail-quantity')).toHaveText('42')

  // Unload back to A1.
  await details.getByRole('button', { name: 'Unload to A1' }).click()
  await page.getByTestId('confirm-unload').click()
  await expect(page.getByTestId('toast')).toContainText(`Pallet ${palletNumber} unloaded from ${target} to A1`)
  await expect(cell).toHaveAttribute('data-state', 'free')
  await expect(page.getByTestId('summary-occupied')).toHaveText(String(before.occupied))
  expect((await admin.cell(target)).pallet).toBeNull()
})

test('transfer point A1 is distinct and cannot be selected as a destination', async ({ page }) => {
  await loginUI(page, 'technician')
  await expect(page.getByTestId('cell-A1')).toHaveAttribute('data-state', 'transfer')
  await page.getByTestId('cell-A1').click()
  await expect(page.getByTestId('pallet-details')).toContainText('transfer point')
  await page.keyboard.press('Escape')
  await page.getByTestId('open-load').click()
  await page.getByRole('combobox', { name: /Destination location/ }).click()
  await expect(page.getByRole('option', { name: 'A1', exact: true })).toHaveCount(0)
})

test('invalid input is rejected without changing stock', async ({ page }) => {
  const [target] = await admin.freeLocations()
  await loginUI(page, 'technician')
  await page.getByTestId('open-load').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pallet number').fill('has space')
  await dialog.getByLabel('Barcode').fill('12')
  await dialog.getByLabel('Item / product name').fill('   ')
  await dialog.getByLabel('Quantity').fill('0')
  await chooseLocation(page, target)
  await dialog.getByRole('button', { name: 'Load pallet' }).click()

  await expect(dialog).toBeVisible()
  await expect(dialog.getByText("1-32 letters, digits, '-' or '_' (no spaces)")).toBeVisible()
  await expect(dialog.getByText("4-64 letters, digits or '-'")).toBeVisible()
  await expect(dialog.getByText('Whole number from 1 to 100000')).toBeVisible()
  expect((await admin.cell(target)).state).toBe('free')

  // The API applies the same rules even if the UI is bypassed.
  const res = await admin.load(target, { quantity: 0 })
  expect(res.status()).toBe(400)
  expect((await res.json()).errors).toHaveProperty('quantity')
  const a1 = await admin.load('A1')
  expect(a1.status()).toBe(400)
})

test('a location taken by another session while the dialog is open is reported, not overwritten', async ({ page }) => {
  const [target] = await admin.freeLocations()
  const mine = uniqueId()
  await loginUI(page, 'technician')
  await page.getByTestId(`cell-${target}`).click()
  await page.getByTestId('pallet-details').getByRole('button', { name: 'Load pallet here' }).click()
  const dialog = page.getByRole('dialog', { name: 'Load pallet' })
  await dialog.getByLabel('Pallet number').fill(mine)
  await dialog.getByLabel('Barcode').fill(mine)
  await dialog.getByLabel('Item / product name').fill('Late arrival')
  await dialog.getByLabel('Quantity').fill('3')

  // Someone else fills the location first.
  const other = await admin.load(target)
  expect(other.status()).toBe(201)
  const otherPallet = (await other.json()).pallet.pallet_number

  await dialog.getByRole('button', { name: 'Load pallet' }).click()
  await expect(page.getByTestId('load-error')).toContainText(`Location ${target} is already occupied`)
  await expect(dialog).toBeVisible()
  // The first pallet is untouched.
  expect((await admin.cell(target)).pallet?.pallet_number).toBe(otherPallet)
})

test('a pallet number already in stock cannot be loaded twice', async ({ page }) => {
  const [first, second] = await admin.freeLocations()
  test.skip(!second, 'needs two free locations')
  const existing = (await (await admin.load(first)).json()).pallet

  await loginUI(page, 'technician')
  await page.getByTestId('open-load').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pallet number').fill(existing.pallet_number)
  await dialog.getByLabel('Barcode').fill(uniqueId())
  await dialog.getByLabel('Item / product name').fill('Duplicate')
  await dialog.getByLabel('Quantity').fill('1')
  await chooseLocation(page, second)
  await dialog.getByRole('button', { name: 'Load pallet' }).click()
  await expect(page.getByTestId('load-error')).toContainText(`Pallet ${existing.pallet_number} is already in stock`)
  expect((await admin.cell(second)).state).toBe('free')
})
