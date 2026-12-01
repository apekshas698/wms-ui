import { Link as RouterLink } from 'react-router-dom'
import { Alert, Button } from '@mui/material'

export default function NotFoundPage() {
  return (
    <Alert severity="info" action={<Button component={RouterLink} to="/">Go to map</Button>}>
      Page not found.
    </Alert>
  )
}
