import { createTheme } from '@mui/material'

// Map colours (brief: green = free, red = occupied). Chosen dark enough for
// white text to meet WCAG AA contrast.
export const mapColors = {
  free: '#2e7d32',
  occupied: '#c62828',
  transfer: '#1565c0',
}

export const theme = createTheme({
  palette: {
    primary: { main: '#1565c0' },
    success: { main: mapColors.free },
    error: { main: mapColors.occupied },
    background: { default: '#f4f6f8' },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
  },
})
