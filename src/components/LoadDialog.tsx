import { useEffect, useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import { ApiError } from '../api/client'
import type { LoadInput, MapCell } from '../api/types'

interface Props {
  open: boolean
  cells: MapCell[]
  presetLocation: string | null
  submitting: boolean
  onClose: () => void
  onSubmit: (input: LoadInput) => Promise<void>
}

const empty = { pallet_number: '', barcode: '', product_name: '', quantity: '', location: '' }
type Form = typeof empty

/** Client-side checks mirror the API's LoadSerializer for fast feedback;
 *  the API re-validates everything. */
function validate(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {}
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(f.pallet_number.trim()))
    e.pallet_number = "1-32 letters, digits, '-' or '_' (no spaces)"
  if (!/^[A-Za-z0-9-]{4,64}$/.test(f.barcode.trim())) e.barcode = "4-64 letters, digits or '-'"
  if (!f.product_name.trim()) e.product_name = 'Required'
  else if (f.product_name.trim().length > 120) e.product_name = 'At most 120 characters'
  const q = Number(f.quantity)
  if (!Number.isInteger(q) || q < 1 || q > 100000) e.quantity = 'Whole number from 1 to 100000'
  if (!f.location) e.location = 'Choose a free storage location'
  return e
}

export default function LoadDialog({ open, cells, presetLocation, submitting, onClose, onSubmit }: Props) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const [form, setForm] = useState<Form>(empty)
  const [touched, setTouched] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm({ ...empty, location: presetLocation ?? '' })
      setTouched(false)
      setServerErrors({})
      setFormError(null)
    }
  }, [open, presetLocation])

  const freeCells = cells.filter((c) => c.state === 'free')
  // If the chosen location got taken (by polling) keep it visible but flagged.
  const selectedTaken = form.location !== '' && !freeCells.some((c) => c.code === form.location)

  const errors = validate(form)
  const show = (field: keyof Form) => serverErrors[field] ?? (touched ? errors[field] : undefined)

  const set = (field: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setServerErrors((s) => ({ ...s, [field]: undefined as unknown as string }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    setFormError(null)
    if (Object.keys(errors).length > 0) return
    try {
      await onSubmit({
        pallet_number: form.pallet_number.trim(),
        barcode: form.barcode.trim(),
        product_name: form.product_name.trim(),
        quantity: Number(form.quantity),
        location: form.location,
      })
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldMap: Record<string, string> = {}
        for (const [k, v] of Object.entries(err.fieldErrors)) fieldMap[k] = v[0]
        if (err.code === 'duplicate_pallet_number') fieldMap.pallet_number = err.message
        if (err.code === 'duplicate_barcode') fieldMap.barcode = err.message
        if (err.code === 'location_occupied') fieldMap.location = err.message
        setServerErrors(fieldMap)
        setFormError(err.message)
      } else {
        setFormError('Load failed.')
      }
    }
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit} noValidate aria-label="Load pallet form">
        <DialogTitle>Load pallet</DialogTitle>
        <DialogContent>
          {formError && (
            <Alert severity="error" sx={{ mb: 1 }} data-testid="load-error">
              {formError}
            </Alert>
          )}
          {freeCells.length === 0 && (
            <Alert severity="warning" sx={{ mb: 1 }}>
              The warehouse is full. Unload a pallet first.
            </Alert>
          )}
          <TextField
            label="Pallet number"
            name="pallet_number"
            value={form.pallet_number}
            onChange={set('pallet_number')}
            error={Boolean(show('pallet_number'))}
            helperText={show('pallet_number') ?? 'e.g. PLT-2001'}
            fullWidth
            margin="dense"
            required
            autoFocus
          />
          <TextField
            label="Barcode"
            name="barcode"
            value={form.barcode}
            onChange={set('barcode')}
            error={Boolean(show('barcode'))}
            helperText={show('barcode') ?? 'Scan or type the barcode'}
            fullWidth
            margin="dense"
            required
          />
          <TextField
            label="Item / product name"
            name="product_name"
            value={form.product_name}
            onChange={set('product_name')}
            error={Boolean(show('product_name'))}
            helperText={show('product_name')}
            fullWidth
            margin="dense"
            required
          />
          <TextField
            label="Quantity"
            name="quantity"
            type="number"
            inputProps={{ min: 1, max: 100000, step: 1, inputMode: 'numeric' }}
            value={form.quantity}
            onChange={set('quantity')}
            error={Boolean(show('quantity'))}
            helperText={show('quantity')}
            fullWidth
            margin="dense"
            required
          />
          <TextField
            select
            label="Destination location"
            name="location"
            value={form.location}
            onChange={set('location')}
            error={Boolean(show('location')) || selectedTaken}
            helperText={
              show('location') ??
              (selectedTaken ? `${form.location} is no longer free - choose another.` : `${freeCells.length} free locations`)
            }
            fullWidth
            margin="dense"
            required
            SelectProps={{ MenuProps: { PaperProps: { sx: { maxHeight: 320 } } } }}
          >
            {selectedTaken && (
              <MenuItem value={form.location} disabled>
                {form.location} (occupied)
              </MenuItem>
            )}
            {freeCells.map((c) => (
              <MenuItem key={c.code} value={c.code}>
                {c.code}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting || freeCells.length === 0}>
            {submitting ? 'Loading…' : 'Load pallet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
