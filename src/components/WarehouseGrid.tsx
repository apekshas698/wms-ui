import { Box, ButtonBase, Typography } from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import SwapVertIcon from '@mui/icons-material/SwapVert'
import type { MapCell } from '../api/types'
import { mapColors } from '../theme'

const COLUMNS = ['A', 'B', 'C', 'D', 'E']
const ROWS = [1, 2, 3, 4, 5]

export const stateLabel: Record<MapCell['state'], string> = {
  free: 'Free',
  occupied: 'Occupied',
  transfer: 'Transfer point',
}

function CellIcon({ state }: { state: MapCell['state'] }) {
  const sx = { fontSize: { xs: 16, sm: 22 } }
  if (state === 'occupied') return <Inventory2Icon sx={sx} aria-hidden />
  if (state === 'transfer') return <SwapVertIcon sx={sx} aria-hidden />
  return <CheckCircleOutlineIcon sx={sx} aria-hidden />
}

export function Legend() {
  const items: { state: MapCell['state']; text: string }[] = [
    { state: 'free', text: 'Free storage' },
    { state: 'occupied', text: 'Occupied storage' },
    { state: 'transfer', text: 'A1 transfer point' },
  ]
  return (
    <Box component="ul" aria-label="Map legend" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, p: 0, m: 0, listStyle: 'none' }}>
      {items.map((i) => (
        <Box component="li" key={i.state} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box
            sx={{
              width: 22,
              height: 22,
              borderRadius: 1,
              bgcolor: mapColors[i.state],
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              border: i.state === 'transfer' ? '2px dashed #fff' : 'none',
              outline: i.state === 'transfer' ? `2px solid ${mapColors.transfer}` : 'none',
            }}
          >
            <CellIcon state={i.state} />
          </Box>
          <Typography variant="body2">{i.text}</Typography>
        </Box>
      ))}
    </Box>
  )
}

export default function WarehouseGrid({
  cells,
  selected,
  onSelect,
}: {
  cells: MapCell[]
  selected: string | null
  onSelect: (cell: MapCell) => void
}) {
  const byCode = new Map(cells.map((c) => [c.code, c]))
  const header = { fontWeight: 600, color: 'text.secondary', textAlign: 'center' as const, alignSelf: 'center' }

  return (
    <Box
      role="grid"
      aria-label="Warehouse floor, columns A to E, rows 1 to 5"
      data-testid="warehouse-grid"
      sx={{
        display: 'grid',
        gridTemplateColumns: 'minmax(16px, 28px) repeat(5, minmax(0, 1fr))',
        gap: { xs: 0.5, sm: 1 },
        width: '100%',
        maxWidth: 640,
      }}
    >
      <Box />
      {COLUMNS.map((col) => (
        <Typography key={col} sx={header} role="columnheader">
          {col}
        </Typography>
      ))}
      {ROWS.map((row) => (
        <Box key={row} role="row" sx={{ display: 'contents' }}>
          <Typography sx={header} role="rowheader">
            {row}
          </Typography>
          {COLUMNS.map((col) => {
            const code = `${col}${row}`
            const cell = byCode.get(code)
            if (!cell) return <Box key={code} />
            const isSelected = selected === code
            const label =
              `${code}, ${stateLabel[cell.state]}` +
              (cell.pallet ? `, pallet ${cell.pallet.pallet_number}, ${cell.pallet.product_name}` : '')
            return (
              <ButtonBase
                key={code}
                role="gridcell"
                data-testid={`cell-${code}`}
                data-state={cell.state}
                aria-label={label}
                aria-selected={isSelected}
                onClick={() => onSelect(cell)}
                sx={{
                  aspectRatio: '1 / 1',
                  borderRadius: 1.5,
                  bgcolor: mapColors[cell.state],
                  color: '#fff',
                  flexDirection: 'column',
                  gap: { xs: 0, sm: 0.25 },
                  p: 0.5,
                  minWidth: 0,
                  overflow: 'hidden',
                  border: cell.is_transfer_point ? '3px dashed rgba(255,255,255,0.9)' : '3px solid transparent',
                  boxShadow: isSelected ? '0 0 0 3px #ffb300' : 'none',
                  transition: 'background-color 200ms, box-shadow 120ms',
                  '&:hover': { filter: 'brightness(1.1)' },
                  '&.Mui-focusVisible': { boxShadow: '0 0 0 3px #ffb300' },
                }}
              >
                <Typography sx={{ fontWeight: 700, fontSize: { xs: 13, sm: 18 }, lineHeight: 1.1 }}>{code}</Typography>
                <CellIcon state={cell.state} />
                <Typography
                  sx={{ fontSize: { xs: 9, sm: 12 }, lineHeight: 1.1, maxWidth: '100%' }}
                  noWrap
                  data-testid={`cell-${code}-status`}
                >
                  {cell.state === 'occupied' ? cell.pallet?.pallet_number : cell.state === 'transfer' ? 'Transfer' : 'Free'}
                </Typography>
              </ButtonBase>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
