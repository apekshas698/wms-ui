import { expect, test } from '@playwright/test'
import { Api, API_BASE_URL, credentials, loginUI } from './helpers'

test.describe('Authentication', () => {
  test('rejects a wrong password and stays on the login page', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('Username').fill(credentials('auditor').username)
    await page.getByLabel('Password').fill('definitely-not-the-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('login-error')).toHaveText('Invalid username or password.')
    await expect(page.getByTestId('current-user')).toHaveCount(0)
  })

  test('logout ends the session', async ({ page }) => {
    await loginUI(page, 'auditor')
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
  })
})

test.describe('Role-based UI', () => {
  const expectations = [
    { role: 'admin', load: true, dashboard: true, users: true },
    { role: 'auditor', load: false, dashboard: true, users: false },
    { role: 'technician', load: true, dashboard: false, users: false },
  ] as const

  for (const e of expectations) {
    test(`${e.role} sees only the features of that role`, async ({ page }) => {
      await loginUI(page, e.role)
      const nav = page.getByRole('navigation').or(page.getByRole('tablist', { name: 'Main navigation' }))
      await expect(nav.getByRole('tab', { name: 'Warehouse map' })).toBeVisible()
      await expect(nav.getByRole('tab', { name: 'Shuttle' })).toBeVisible()
      await expect(nav.getByRole('tab', { name: 'Dashboard' })).toHaveCount(e.dashboard ? 1 : 0)
      await expect(nav.getByRole('tab', { name: 'Users' })).toHaveCount(e.users ? 1 : 0)
      await expect(page.getByTestId('warehouse-grid')).toBeVisible()
      await expect(page.getByTestId('open-load')).toHaveCount(e.load ? 1 : 0)
    })
  }

  test('auditor cannot open user administration by URL', async ({ page }) => {
    await loginUI(page, 'auditor')
    await page.goto('/users')
    await expect(page.getByTestId('access-denied')).toBeVisible()
    await expect(page.getByTestId('users-table')).toHaveCount(0)
  })
})

test.describe('Backend enforces roles (not just the UI)', () => {
  test('API rejects calls outside each role', async ({ request }) => {
    // No token at all.
    expect((await request.get(`${API_BASE_URL}/api/warehouse/map/`)).status()).toBe(401)

    const auditor = await Api.as('auditor')
    const technician = await Api.as('technician')
    try {
      const [free] = await auditor.freeLocations()
      const auditorLoad = await auditor.load(free)
      expect(auditorLoad.status()).toBe(403)
      expect(await auditorLoad.json()).toMatchObject({ code: 'permission_denied' })
      // The rejected load must not have changed the warehouse.
      expect((await auditor.cell(free)).state).toBe('free')

      expect((await auditor.raw.get('/api/users/')).status()).toBe(403)
      expect((await technician.raw.get('/api/dashboard/')).status()).toBe(403)
      expect((await technician.raw.get('/api/users/')).status()).toBe(403)
      // Every role may read the shuttle.
      expect((await technician.raw.get('/api/shuttle/')).status()).toBe(200)
    } finally {
      await auditor.dispose()
      await technician.dispose()
    }
  })
})
