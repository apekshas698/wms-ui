import type { ReactNode } from 'react'
import { Alert } from '@mui/material'
import { useAuth } from '../auth/AuthContext'
import type { Role } from '../api/types'

/** UI-side guard only. The API enforces the same rule independently. */
export default function RequireRole({
  allowed,
  children,
}: {
  allowed: (role?: Role | null) => boolean
  children: ReactNode
}) {
  const { user } = useAuth()
  if (!allowed(user?.role)) {
    return (
      <Alert severity="warning" data-testid="access-denied">
        You do not have access to this page.
      </Alert>
    )
  }
  return <>{children}</>
}
