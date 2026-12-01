/**
 * Tiny fetch wrapper for the Django API.
 *
 * - Adds the auth token ("Authorization: Token <key>").
 * - Turns non-2xx responses into ApiError carrying the API's
 *   {detail, code, errors} body so screens can show precise messages.
 * - On 401 it notifies the auth layer (token revoked / user deactivated).
 */
import type {
  Dashboard,
  LoadInput,
  Movement,
  OperationResult,
  Pallet,
  Role,
  Shuttle,
  User,
  WarehouseMap,
} from './types'

export const API_BASE_URL = __API_BASE_URL__

const TOKEN_KEY = 'wms.token'

export class ApiError extends Error {
  status: number
  code?: string
  fieldErrors: Record<string, string[]>

  constructor(status: number, message: string, code?: string, fieldErrors: Record<string, string[]> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage unavailable (private mode) - token lives only in memory then */
  }
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Token ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.', 'network_error')
  }

  if (response.status === 204) return undefined as T

  let data: { detail?: string; code?: string; errors?: Record<string, string[]> } | null = null
  try {
    data = await response.json()
  } catch {
    /* non-JSON body, e.g. a proxy error page */
  }

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized()
    throw new ApiError(
      response.status,
      data?.detail ?? `Request failed (HTTP ${response.status}).`,
      data?.code,
      data?.errors ?? {},
    )
  }
  return data as unknown as T
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login/', { method: 'POST', body: { username, password } }),
  logout: () => request<void>('/api/auth/logout/', { method: 'POST' }),
  me: () => request<User>('/api/auth/me/'),

  map: () => request<WarehouseMap>('/api/warehouse/map/'),
  pallet: (id: number) => request<Pallet & { movements: Movement[] }>(`/api/pallets/${id}/`),
  load: (input: LoadInput) => request<OperationResult>('/api/operations/load/', { method: 'POST', body: input }),
  unload: (location: string, palletId: number) =>
    request<OperationResult>('/api/operations/unload/', {
      method: 'POST',
      body: { location, pallet_id: palletId },
    }),
  movements: (limit = 20) => request<Movement[]>(`/api/movements/?limit=${limit}`),
  shuttle: () => request<Shuttle>('/api/shuttle/'),
  dashboard: () => request<Dashboard>('/api/dashboard/'),

  users: () => request<User[]>('/api/users/'),
  createUser: (input: { username: string; password: string; role: Exclude<Role, 'admin'> }) =>
    request<User>('/api/users/', { method: 'POST', body: input }),
  updateUser: (id: number, patch: { role?: Exclude<Role, 'admin'>; is_active?: boolean }) =>
    request<User>(`/api/users/${id}/`, { method: 'PATCH', body: patch }),
  setPassword: (id: number, password: string) =>
    request<void>(`/api/users/${id}/set-password/`, { method: 'POST', body: { password } }),
}
