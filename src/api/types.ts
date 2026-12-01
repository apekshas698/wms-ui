// Shapes returned by the Django API (see wms-api/warehouse/serializers.py).

export type Role = 'admin' | 'auditor' | 'technician'

export interface User {
  id: number
  username: string
  role: Role | null
  is_active: boolean
  date_joined: string
  last_login: string | null
}

export interface Pallet {
  id: number
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
  status: 'in_stock' | 'unloaded'
  location: string | null
  last_location: string
  loaded_at: string
  loaded_by: string | null
  unloaded_at: string | null
  unloaded_by: string | null
}

export type CellState = 'transfer' | 'free' | 'occupied'

export interface MapCell {
  code: string
  column: string
  row: number
  is_transfer_point: boolean
  state: CellState
  pallet: Pallet | null
}

export interface Summary {
  capacity: number
  occupied: number
  free: number
}

export interface WarehouseMap {
  locations: MapCell[]
  summary: Summary
}

export interface OperationResult {
  detail: string
  pallet: Pallet
  map: WarehouseMap
}

export interface Movement {
  id: number
  movement_type: 'load' | 'unload'
  pallet_number: string
  product_name: string
  from_location: string
  to_location: string
  performed_by: string | null
  created_at: string
}

export interface Shuttle {
  identifier: string
  status: 'idle' | 'busy' | 'charging' | 'error' | 'offline'
  battery_percent: number
  last_location: string | null
  last_operation_at: string | null
  updated_at: string
}

export interface HistoryPoint {
  date: string
  occupied: number
  free: number
  capacity: number
  as_of: string
  is_today: boolean
}

export interface Dashboard {
  current: Summary & {
    occupancy_percent: number
    total_quantity: number
    distinct_products: number
    oldest_pallet: Pallet | null
  }
  history: HistoryPoint[]
  history_definition: string
  by_product: { product_name: string; pallets: number; quantity: number }[]
  by_row: { row: number; occupied: number; capacity: number }[]
  pallets: Pallet[]
  recent_movements: Movement[]
}

export interface LoadInput {
  pallet_number: string
  barcode: string
  product_name: string
  quantity: number
  location: string
}
