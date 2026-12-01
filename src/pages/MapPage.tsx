import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Drawer,
  IconButton,
  Paper,
  Skeleton,
  Snackbar,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import AddBoxIcon from '@mui/icons-material/AddBox'
import CloseIcon from '@mui/icons-material/Close'
import { api, ApiError } from '../api/client'
import type { LoadInput, MapCell } from '../api/types'
import { can, useAuth } from '../auth/AuthContext'
import WarehouseGrid, { Legend } from '../components/WarehouseGrid'
import LoadDialog from '../components/LoadDialog'
import PalletDetails from '../components/PalletDetails'
import { formatTime } from '../format'

/** Brief: changes from other sessions must appear within 5 s; we poll every 3 s
 *  while the tab is visible (React Query pauses polling for hidden tabs). */
export const MAP_POLL_MS = 3000

type Toast = { severity: 'success' | 'error' | 'info'; message: string } | null

export default function MapPage() {
  const { user } = useAuth()
  const canOperate = can.operate(user?.role)
  const queryClient = useQueryClient()
  const theme = useTheme()
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'))

  const [selected, setSelected] = useState<string | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const [presetLocation, setPresetLocation] = useState<string | null>(null)
  const [unloadTarget, setUnloadTarget] = useState<MapCell | null>(null)
  const [toast, setToast] = useState<Toast>(null)

  const mapQuery = useQuery({ queryKey: ['map'], queryFn: api.map, refetchInterval: MAP_POLL_MS })
  const cells = mapQuery.data?.locations ?? []
  const selectedCell = cells.find((c) => c.code === selected) ?? null

  const afterOperation = (result: { map: unknown }) => {
    // The API returns the fresh map with every operation - show it at once.
    queryClient.setQueryData(['map'], result.map)
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['shuttle'] })
  }

  const loadMutation = useMutation({ mutationFn: api.load })
  const unloadMutation = useMutation({
    mutationFn: ({ location, palletId }: { location: string; palletId: number }) => api.unload(location, palletId),
  })

  async function handleLoad(input: LoadInput) {
    const result = await loadMutation.mutateAsync(input) // errors are shown inside the dialog
    afterOperation(result)
    setLoadOpen(false)
    setSelected(result.pallet.location)
    setToast({ severity: 'success', message: result.detail })
  }

  async function handleUnloadConfirm() {
    if (!unloadTarget?.pallet) return
    try {
      const result = await unloadMutation.mutateAsync({
        location: unloadTarget.code,
        palletId: unloadTarget.pallet.id,
      })
      afterOperation(result)
      setToast({ severity: 'success', message: result.detail })
    } catch (err) {
      setToast({ severity: 'error', message: err instanceof ApiError ? err.message : 'Unload failed.' })
      mapQuery.refetch()
    } finally {
      setUnloadTarget(null)
    }
  }

  function openLoad(code: string | null) {
    setPresetLocation(code)
    setLoadOpen(true)
  }

  const details = selectedCell && (
    <PalletDetails
      cell={selectedCell}
      canOperate={canOperate}
      onLoadHere={(code) => openLoad(code)}
      onUnload={(cell) => setUnloadTarget(cell)}
    />
  )
  const summary = mapQuery.data?.summary

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={1}>
        <Box>
          <Typography variant="h5" component="h2">
            Warehouse map
          </Typography>
          {summary && (
            <Typography color="text.secondary" data-testid="map-summary">
              <span data-testid="summary-occupied">{summary.occupied}</span> occupied ·{' '}
              <span data-testid="summary-free">{summary.free}</span> free · {summary.capacity} storage locations
            </Typography>
          )}
        </Box>
        {canOperate && (
          <Button variant="contained" startIcon={<AddBoxIcon />} onClick={() => openLoad(null)} data-testid="open-load">
            Load pallet
          </Button>
        )}
      </Stack>

      {mapQuery.isError && (
        <Alert severity="warning" data-testid="map-stale">
          {mapQuery.data ? 'Live updates paused: ' : ''}
          {mapQuery.error instanceof ApiError ? mapQuery.error.message : 'Could not load the map.'}
        </Alert>
      )}

      <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
        <Paper sx={{ p: { xs: 1.5, sm: 3 }, flex: 1, minWidth: 0 }}>
          <Stack spacing={2} alignItems="center">
            {mapQuery.isPending ? (
              <Skeleton variant="rounded" sx={{ width: '100%', maxWidth: 640, aspectRatio: '1 / 1', height: 'auto' }} />
            ) : (
              <WarehouseGrid cells={cells} selected={selected} onSelect={(c) => setSelected(c.code)} />
            )}
            <Legend />
            <Typography variant="caption" color="text.secondary" data-testid="last-updated">
              {mapQuery.dataUpdatedAt ? `Updated ${formatTime(mapQuery.dataUpdatedAt)} · refreshes every ${MAP_POLL_MS / 1000}s` : ''}
            </Typography>
            {!selectedCell && (
              <Typography variant="body2" color="text.secondary">
                Select a location to see its details.
              </Typography>
            )}
          </Stack>
        </Paper>

        {isDesktop && selectedCell && (
          <Paper sx={{ p: 3, width: 340, flexShrink: 0, position: 'relative' }}>
            <IconButton aria-label="Close details" onClick={() => setSelected(null)} sx={{ position: 'absolute', top: 8, right: 8 }}>
              <CloseIcon />
            </IconButton>
            {details}
          </Paper>
        )}
      </Box>

      {!isDesktop && (
        <Drawer anchor="bottom" open={Boolean(selectedCell)} onClose={() => setSelected(null)} PaperProps={{ sx: { p: 2, pb: 3, borderTopLeftRadius: 12, borderTopRightRadius: 12 } }}>
          <IconButton aria-label="Close details" onClick={() => setSelected(null)} sx={{ position: 'absolute', top: 8, right: 8 }}>
            <CloseIcon />
          </IconButton>
          {details}
        </Drawer>
      )}

      <LoadDialog
        open={loadOpen}
        cells={cells}
        presetLocation={presetLocation}
        submitting={loadMutation.isPending}
        onClose={() => setLoadOpen(false)}
        onSubmit={handleLoad}
      />

      <Dialog open={Boolean(unloadTarget)} onClose={() => !unloadMutation.isPending && setUnloadTarget(null)}>
        <DialogTitle>Unload pallet?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The shuttle will move pallet <strong>{unloadTarget?.pallet?.pallet_number}</strong> (
            {unloadTarget?.pallet?.product_name}, qty {unloadTarget?.pallet?.quantity}) from{' '}
            <strong>{unloadTarget?.code}</strong> to A1. It will leave warehouse stock.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUnloadTarget(null)} disabled={unloadMutation.isPending}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={handleUnloadConfirm} disabled={unloadMutation.isPending} data-testid="confirm-unload">
            {unloadMutation.isPending ? 'Unloading…' : 'Unload'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={6000}
        onClose={(_, reason) => reason !== 'clickaway' && setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} data-testid="toast" sx={{ width: '100%' }}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  )
}
