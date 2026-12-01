import { expect, test } from '@playwright/test'
import { API_BASE_URL, loginUI } from './helpers'

test('admin creates a technician, who can operate until access is removed', async ({ browser, page, request }) => {
  const username = `e2e_tech_${Date.now().toString(36)}`
  const password = `E2e-${Math.random().toString(36).slice(2)}-Pass!`

  // Admin creates the user.
  await loginUI(page, 'admin')
  await page.getByRole('tab', { name: 'Users' }).click()
  await page.getByTestId('open-create-user').click()
  const dialog = page.getByRole('dialog', { name: 'Create user' })
  await dialog.getByLabel('Username').fill(username)
  await dialog.getByLabel('Initial password').fill('short')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByTestId('create-user-error')).toContainText('at least 12 characters')
  await dialog.getByLabel('Initial password').fill(password)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByTestId('toast')).toContainText(`User ${username} created as technician`)
  await expect(page.getByTestId(`user-status-${username}`)).toHaveText('Active')

  // New technician signs in (separate browser context) and has operator controls.
  const techContext = await browser.newContext()
  const techPage = await techContext.newPage()
  await loginUI(techPage, { username, password })
  await expect(techPage.getByTestId('open-load')).toBeVisible()

  // Admin removes access.
  page.once('dialog', (d) => d.accept())
  await page.getByTestId(`toggle-access-${username}`).click()
  await expect(page.getByTestId(`user-status-${username}`)).toHaveText('Removed')

  // The technician's open session is ended on its next poll, and login is refused.
  await expect(techPage).toHaveURL(/\/login$/, { timeout: 10_000 })
  const login = await request.post(`${API_BASE_URL}/api/auth/login/`, { data: { username, password } })
  expect(login.status()).toBe(401)
  await techContext.close()
})
