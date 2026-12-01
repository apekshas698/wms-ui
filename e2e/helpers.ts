/**
 * Shared helpers for the e2e suite.
 *
 * Data strategy: tests never assume a particular seeded layout. They ask the
 * API for the current map, pick free locations at run time, create pallets
 * with unique "E2E-" numbers, and remove them again in cleanup - so the suite
 * is repeatable against a fresh or a previously used database.
 */
import { expect, request, type APIRequestContext, type Page } from '@playwright/test'

export type RoleName = 'admin' | 'auditor' | 'technician'

export const API_BASE_URL = (process.env.API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

export function credentials(role: RoleName) {
  const key = role.toUpperCase()
  const username = process.env[`EVAL_${key}_USERNAME`]
  const password = process.env[`EVAL_${key}_PASSWORD`]
  if (!username || !password) {
    throw new Error(`EVAL_${key}_USERNAME and EVAL_${key}_PASSWORD must be set`)
  }
  return { username, password }
}

/** Unique, valid pallet number / barcode for this run. */
export function uniqueId(prefix = 'E2E') {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`.toUpperCase()
  return `${prefix}-${suffix}`
}

export async function loginUI(page: Page, role: RoleName | { username: string; password: string }) {
  const { username, password } = typeof role === 'string' ? credentials(role) : role
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('current-user')).toContainText(username)
}

export interface MapCell {
  code: string
  state: 'transfer' | 'free' | 'occupied'
  pallet: null | { id: number; pallet_number: string; barcode: string; product_name: string; quantity: number }
}

/** Thin authenticated API client used for arranging and verifying state. */
export class Api {
  private ctx: APIRequestContext

  private constructor(ctx: APIRequestContext) {
    this.ctx = ctx
  }

  static async as(role: RoleName): Promise<Api> {
    const { username, password } = credentials(role)
    const anon = await request.newContext({ baseURL: API_BASE_URL })
    const res = await anon.post('/api/auth/login/', { data: { username, password } })
    expect(res.status(), `API login as ${role}`).toBe(200)
    const { token } = await res.json()
    await anon.dispose()
    return new Api(
      await request.newContext({ baseURL: API_BASE_URL, extraHTTPHeaders: { Authorization: `Token ${token}` } }),
    )
  }

  get raw() {
    return this.ctx
  }

  async map(): Promise<{ locations: MapCell[]; summary: { occupied: number; free: number; capacity: number } }> {
    const res = await this.ctx.get('/api/warehouse/map/')
    expect(res.ok()).toBeTruthy()
    return res.json()
  }

  async freeLocations(): Promise<string[]> {
    const free = (await this.map()).locations.filter((c) => c.state === 'free').map((c) => c.code)
    if (free.length === 0) throw new Error('Warehouse is full - the e2e suite needs at least one free location')
    return free
  }

  async cell(code: string): Promise<MapCell> {
    return (await this.map()).locations.find((c) => c.code === code)!
  }

  async load(location: string, overrides: Partial<{ pallet_number: string; barcode: string; product_name: string; quantity: number }> = {}) {
    const id = uniqueId()
    const res = await this.ctx.post('/api/operations/load/', {
      data: { pallet_number: id, barcode: id, product_name: 'E2E test goods', quantity: 7, location, ...overrides },
    })
    return res
  }

  /** Unload every pallet created by the suite (pallet number starts with E2E-). */
  async cleanupE2EPallets() {
    for (const cell of (await this.map()).locations) {
      if (cell.pallet?.pallet_number.startsWith('E2E-')) {
        await this.ctx.post('/api/operations/unload/', { data: { location: cell.code } })
      }
    }
  }

  async dispose() {
    await this.ctx.dispose()
  }
}
