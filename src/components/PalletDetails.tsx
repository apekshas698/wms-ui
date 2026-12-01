import { Box, Button, Chip, Divider, Stack, Typography } from '@mui/material'
import type { MapCell } from '../api/types'
import { stateLabel } from './WarehouseGrid'
import { formatDateTime } from '../format'

/** Side/bottom panel for the selected location. Always rendered from the
 *  latest polled map, so it reflects changes made in other sessions. */
export default function PalletDetails({
  cell,
  canOperate,
  onLoadHere,
  onUnload,
}: {
  cell: MapCell
  canOperate: boolean
  onLoadHere: (code: string) => void
  onUnload: (cell: MapCell) => void
}) {
  const p = cell.pallet
  return (
    <Box data-testid="pallet-details" aria-live="polite">
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Typography variant="h6" component="h2">
          Location {cell.code}
        </Typography>
        <Chip
          size="small"
          label={stateLabel[cell.state]}
          color={cell.state === 'occupied' ? 'error' : cell.state === 'free' ? 'success' : 'primary'}
          data-testid="details-state"
        />
      </Stack>

      {cell.state === 'transfer' && (
        <Typography color="text.secondary">
          A1 is the transfer point where pallets enter and leave. It never stores stock.
        </Typography>
      )}

      {cell.state === 'free' && (
        <>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            This storage location is free.
          </Typography>
          {canOperate && (
            <Button variant="contained" onClick={() => onLoadHere(cell.code)}>
              Load pallet here
            </Button>
          )}
        </>
      )}

      {p && (
        <>
          <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.5, m: 0 }}>
            {[
              ['Pallet number', p.pallet_number],
              ['Barcode', p.barcode],
              ['Product', p.product_name],
              ['Quantity', String(p.quantity)],
              ['Loaded at', formatDateTime(p.loaded_at)],
              ['Loaded by', p.loaded_by ?? '—'],
            ].map(([k, v]) => (
              <Box key={k} sx={{ display: 'contents' }}>
                <Typography component="dt" color="text.secondary" variant="body2">
                  {k}
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 500, wordBreak: 'break-word' }} data-testid={`detail-${k.toLowerCase().replace(/ /g, '-')}`}>
                  {v}
                </Typography>
              </Box>
            ))}
          </Box>
          {canOperate && (
            <>
              <Divider sx={{ my: 2 }} />
              <Button variant="contained" color="error" onClick={() => onUnload(cell)}>
                Unload to A1
              </Button>
            </>
          )}
        </>
      )}
    </Box>
  )
}
