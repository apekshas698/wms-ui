import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Chip,
  InputAdornment,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, ApiError } from '../api/client'
import type { HistoryPoint } from '../api/types'
import { formatDateTime, formatDay } from '../format'
import { mapColors } from '../theme'

// Chart colours: occupied keeps the map's red; free capacity is a light neutral
// so the two differ in lightness (red/green alone fails colour-blind checks).
const CHART = { occupied: mapColors.occupied, free: '#cfd8dc' }

function Stat({ label, value, testId, hint }: { label: string; value: string | number; testId: string; hint?: string }) {
  return (
    <Paper sx={{ p: 2, flex: '1 1 140px', minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h4" component="p" data-testid={testId} sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
      {hint && (
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Paper>
  )
}

function HistoryChart({ data }: { data: HistoryPoint[] }) {
  const rows = data.map((p) => ({ ...p, label: p.is_today ? 'Today' : formatDay(p.date) }))
  return (
    <Box sx={{ width: '100%', height: 300 }} data-testid="history-chart">
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
          <CartesianGrid vertical={false} stroke="#e0e0e0" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#bdbdbd' }} />
          <YAxis allowDecimals={false} domain={[0, data[0]?.capacity ?? 24]} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: 'rgba(0,0,0,0.04)' }}
            formatter={(value: number, name: string) => [`${value} locations`, name]}
            labelFormatter={(label, payload) => {
              const p = payload?.[0]?.payload as HistoryPoint | undefined
              return p ? `${label} (${p.is_today ? 'as of now' : 'end of day'})` : String(label)
            }}
          />
          {/* Legend text stays in body ink; the swatch carries the colour. */}
          <Legend formatter={(value) => <span style={{ color: '#424242' }}>{value}</span>} />
          <Bar dataKey="occupied" name="Occupied" stackId="a" fill={CHART.occupied} stroke="#fff" strokeWidth={1} />
          <Bar dataKey="free" name="Free capacity" stackId="a" fill={CHART.free} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  )
}

export default function DashboardPage() {
  const { data, isPending, error } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard, refetchInterval: 15000 })
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [search, setSearch] = useState('')

  const pallets = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!data) return []
    if (!q) return data.pallets
    return data.pallets.filter((p) =>
      [p.pallet_number, p.barcode, p.product_name, p.location ?? ''].some((v) => v.toLowerCase().includes(q)),
    )
  }, [data, search])

  if (isPending) return <Skeleton variant="rounded" height={400} />
  if (error || !data)
    return <Alert severity="error">{error instanceof ApiError ? error.message : 'Could not load the dashboard.'}</Alert>

  const c = data.current
  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">
        Auditor dashboard
      </Typography>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <Stat label="Occupied" value={c.occupied} testId="stat-occupied" hint={`${c.occupancy_percent}% of ${c.capacity}`} />
        <Stat label="Free" value={c.free} testId="stat-free" />
        <Stat label="Units in stock" value={c.total_quantity} testId="stat-quantity" />
        <Stat label="Products" value={c.distinct_products} testId="stat-products" />
      </Box>

      <Paper sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Typography variant="h6" component="h3">
            Occupancy, last 7 days
          </Typography>
          <Tabs value={view} onChange={(_, v) => setView(v)} aria-label="History view">
            <Tab label="Chart" value="chart" />
            <Tab label="Table" value="table" />
          </Tabs>
        </Stack>
        {view === 'chart' ? (
          <HistoryChart data={data.history} />
        ) : (
          <TableContainer>
            <Table size="small" data-testid="history-table">
              <TableHead>
                <TableRow>
                  <TableCell>Day</TableCell>
                  <TableCell align="right">Occupied</TableCell>
                  <TableCell align="right">Free</TableCell>
                  <TableCell>Measured at</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.history.map((h) => (
                  <TableRow key={h.date}>
                    <TableCell>{h.is_today ? 'Today' : formatDay(h.date)}</TableCell>
                    <TableCell align="right">{h.occupied}</TableCell>
                    <TableCell align="right">{h.free}</TableCell>
                    <TableCell>{h.is_today ? 'Now' : 'End of day'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }} data-testid="history-definition">
          {data.history_definition}
        </Typography>
      </Paper>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Paper sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" component="h3" gutterBottom>
            Stock by product
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell align="right">Pallets</TableCell>
                <TableCell align="right">Units</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.by_product.map((p) => (
                <TableRow key={p.product_name}>
                  <TableCell>{p.product_name}</TableCell>
                  <TableCell align="right">{p.pallets}</TableCell>
                  <TableCell align="right">{p.quantity}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
        <Paper sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" component="h3" gutterBottom>
            Occupancy by row
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Row</TableCell>
                <TableCell align="right">Occupied / capacity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.by_row.map((r) => (
                <TableRow key={r.row}>
                  <TableCell>Row {r.row}{r.row === 1 ? ' (incl. A1 transfer)' : ''}</TableCell>
                  <TableCell align="right">
                    {r.occupied} / {r.capacity}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {c.oldest_pallet && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Oldest pallet in stock: <strong>{c.oldest_pallet.pallet_number}</strong> at {c.oldest_pallet.location}, loaded{' '}
              {formatDateTime(c.oldest_pallet.loaded_at)}
            </Typography>
          )}
        </Paper>
      </Box>

      <Paper sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1} sx={{ mb: 1 }}>
          <Typography variant="h6" component="h3">
            Pallets in stock ({data.pallets.length})
          </Typography>
          <TextField
            size="small"
            placeholder="Search pallet, barcode, product, location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            inputProps={{ 'aria-label': 'Search pallets' }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
            sx={{ minWidth: { sm: 320 } }}
          />
        </Stack>
        <TableContainer sx={{ maxHeight: 420 }}>
          <Table size="small" stickyHeader data-testid="pallet-table">
            <TableHead>
              <TableRow>
                <TableCell>Location</TableCell>
                <TableCell>Pallet</TableCell>
                <TableCell>Barcode</TableCell>
                <TableCell>Product</TableCell>
                <TableCell align="right">Qty</TableCell>
                <TableCell>Loaded</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pallets.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell>{p.location}</TableCell>
                  <TableCell>{p.pallet_number}</TableCell>
                  <TableCell>{p.barcode}</TableCell>
                  <TableCell>{p.product_name}</TableCell>
                  <TableCell align="right">{p.quantity}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(p.loaded_at)}</TableCell>
                  <TableCell>{p.loaded_by ?? '—'}</TableCell>
                </TableRow>
              ))}
              {pallets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>No pallets match.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="h6" component="h3" gutterBottom>
          Recent movements
        </Typography>
        <TableContainer>
          <Table size="small" data-testid="movement-table">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Pallet</TableCell>
                <TableCell>Route</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.recent_movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(m.created_at)}</TableCell>
                  <TableCell>
                    <Chip size="small" variant="outlined" label={m.movement_type === 'load' ? 'Load' : 'Unload'} />
                  </TableCell>
                  <TableCell>
                    {m.pallet_number} · {m.product_name}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {m.from_location} → {m.to_location}
                  </TableCell>
                  <TableCell>{m.performed_by ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Stack>
  )
}
