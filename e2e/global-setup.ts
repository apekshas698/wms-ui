/**
 * Fail fast with a clear message if the environment is not ready, instead of
 * every test timing out.
 */
import { request } from '@playwright/test'
import { API_BASE_URL, credentials } from './helpers'

export default async function globalSetup() {
  for (const role of ['admin', 'auditor', 'technician'] as const) credentials(role)

  const ctx = await request.newContext()
  try {
    const health = await ctx.get(`${API_BASE_URL}/health/`)
    if (!health.ok()) throw new Error(`API health check failed: HTTP ${health.status()}`)
    const body = await health.json()
    if (body.locations !== 25) {
      throw new Error(`API database is not seeded (found ${body.locations} locations). Run: python manage.py seed_demo`)
    }
  } catch (err) {
    throw new Error(`API not reachable at ${API_BASE_URL}: ${(err as Error).message}`)
  } finally {
    await ctx.dispose()
  }
}
