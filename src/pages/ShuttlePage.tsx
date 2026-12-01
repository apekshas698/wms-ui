import { useQuery } from '@tanstack/react-query'
import { Alert, Box, Chip, LinearProgress, Paper, Skeleton, Stack, Typography } from '@mui/material'
import BatteryChargingFullIcon from '@mui/icons-material/BatteryChargingFull'
import { api, ApiError } from '../api/client'
import type { Shuttle } from '../api/types'
import { formatDateTime } from '../format'

const statusColor: Record<Shuttle['status'], 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  idle: 'success',
  busy: 'info',
  charging: 'warning',
  error: 'error',
  offline: 'default',
}

export default function ShuttlePage() {
  const { data, isPending, error } = useQuery({ queryKey: ['shuttle'], queryFn: api.shuttle, refetchInterval: 10000 })

  if (isPending) return <Skeleton variant="rounded" height={200} />
  if (error || !data)
    return <Alert severity="error">{error instanceof ApiError ? error.message : 'Could not load shuttle status.'}</Alert>

  const battery = data.battery_percent
  const batteryColor = battery < 20 ? 'error' : battery < 50 ? 'warning' : 'success'

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h2">
        Shuttle status
      </Typography>
      <Paper sx={{ p: { xs: 2, sm: 3 }, maxWidth: 520 }} data-testid="shuttle-card">
        <Stack spacing={2}>
          <Box>
            <Typography color="text.secondary" variant="body2">
              Identifier
            </Typography>
            <Typography variant="h4" data-testid="shuttle-id">
              {data.identifier}
            </Typography>
          </Box>
          <Box>
            <Typography color="text.secondary" variant="body2" gutterBottom>
              Status
            </Typography>
            <Chip label={data.status.toUpperCase()} color={statusColor[data.status]} data-testid="shuttle-status" />
            {(data.status === 'error' || data.status === 'offline') && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                Load and unload operations are paused while the shuttle is {data.status}.
              </Alert>
            )}
          </Box>
          <Box>
            <Stack direction="row" alignItems="center" spacing={1}>
              <BatteryChargingFullIcon color={batteryColor} />
              <Typography color="text.secondary" variant="body2">
                Battery
              </Typography>
              <Typography fontWeight={600} data-testid="shuttle-battery">
                {battery}%
              </Typography>
            </Stack>
            <LinearProgress
              variant="determinate"
              value={battery}
              color={batteryColor}
              sx={{ height: 10, borderRadius: 5, mt: 1 }}
              aria-label={`Battery ${battery}%`}
            />
          </Box>
          <Typography variant="body2" color="text.secondary">
            Last operation: {data.last_location ? `moved to ${data.last_location}` : 'none'} ·{' '}
            {formatDateTime(data.last_operation_at)}
          </Typography>
        </Stack>
      </Paper>
    </Stack>
  )
}
