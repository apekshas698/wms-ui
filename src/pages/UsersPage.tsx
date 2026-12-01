import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Skeleton,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import { api, ApiError } from '../api/client'
import type { User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { formatDateTime } from '../format'

type AssignableRole = 'auditor' | 'technician'

function errorText(err: unknown, field?: string): string {
  if (err instanceof ApiError) return (field && err.fieldErrors[field]?.[0]) || err.message
  return 'Something went wrong.'
}

function CreateUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (u: User) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AssignableRole>('technician')
  const mutation = useMutation({ mutationFn: api.createUser })

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const user = await mutation.mutateAsync({ username: username.trim(), password, role })
      onCreated(user)
      setUsername('')
      setPassword('')
      mutation.reset()
    } catch {
      /* rendered below from mutation.error */
    }
  }
  const err = mutation.error
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit} aria-label="Create user form">
        <DialogTitle>Create user</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1 }} data-testid="create-user-error">{errorText(err)}</Alert>}
          <TextField label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} fullWidth margin="dense" required autoFocus error={Boolean(err instanceof ApiError && err.fieldErrors.username)} />
          <TextField
            label="Initial password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            fullWidth
            margin="dense"
            required
            helperText="12-128 characters, no spaces"
            error={Boolean(err instanceof ApiError && err.fieldErrors.password)}
          />
          <TextField select label="Role" name="role" value={role} onChange={(e) => setRole(e.target.value as AssignableRole)} fullWidth margin="dense">
            <MenuItem value="technician">Technician</MenuItem>
            <MenuItem value="auditor">Auditor</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            Create
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [password, setPassword] = useState('')
  const mutation = useMutation({ mutationFn: (pw: string) => api.setPassword(user!.id, pw) })
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await mutation.mutateAsync(password)
      onDone(`Password for ${user?.username} was reset. Their existing sessions were signed out.`)
      setPassword('')
      mutation.reset()
    } catch {
      /* shown below */
    }
  }
  return (
    <Dialog open={Boolean(user)} onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>Reset password for {user?.username}</DialogTitle>
        <DialogContent>
          {mutation.error && <Alert severity="error" sx={{ mb: 1 }}>{errorText(mutation.error, 'password')}</Alert>}
          <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} fullWidth margin="dense" required autoFocus helperText="12-128 characters, no spaces" />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            Set password
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

export default function UsersPage() {
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({ queryKey: ['users'], queryFn: api.users })
  const [createOpen, setCreateOpen] = useState(false)
  const [pwUser, setPwUser] = useState<User | null>(null)
  const [toast, setToast] = useState<{ severity: 'success' | 'error'; message: string } | null>(null)

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: { role?: AssignableRole; is_active?: boolean } }) => api.updateUser(id, patch),
    onSuccess: (u) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setToast({ severity: 'success', message: `${u.username} updated.` })
    },
    onError: (err) => setToast({ severity: 'error', message: errorText(err) }),
  })

  function toggleActive(u: User) {
    if (u.is_active && !window.confirm(`Remove access for ${u.username}? They will be signed out immediately.`)) return
    update.mutate({ id: u.id, patch: { is_active: !u.is_active } })
  }

  if (isPending) return <Skeleton variant="rounded" height={300} />
  if (error || !data) return <Alert severity="error">{errorText(error)}</Alert>

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="h5" component="h2">
          User administration
        </Typography>
        <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => setCreateOpen(true)} data-testid="open-create-user">
          Create user
        </Button>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Admins can create auditors and technicians, change their role, reset passwords and remove access. Admin accounts are managed by
        the operator (seed command / Django admin) so the system can't be locked out.
      </Typography>
      <Paper>
        <TableContainer>
          <Table size="small" data-testid="users-table">
            <TableHead>
              <TableRow>
                <TableCell>Username</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Access</TableCell>
                <TableCell>Last login</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((u) => {
                const managed = u.role !== 'admin' && u.id !== me?.id
                return (
                  <TableRow key={u.id} data-testid={`user-row-${u.username}`}>
                    <TableCell>{u.username}</TableCell>
                    <TableCell>
                      {managed ? (
                        <TextField
                          select
                          size="small"
                          value={u.role ?? ''}
                          onChange={(e) => update.mutate({ id: u.id, patch: { role: e.target.value as AssignableRole } })}
                          inputProps={{ 'aria-label': `Role for ${u.username}` }}
                          sx={{ minWidth: 130 }}
                        >
                          <MenuItem value="technician">Technician</MenuItem>
                          <MenuItem value="auditor">Auditor</MenuItem>
                        </TextField>
                      ) : (
                        <Chip size="small" label={u.role ?? 'none'} />
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={u.is_active ? 'Active' : 'Removed'}
                        color={u.is_active ? 'success' : 'default'}
                        variant={u.is_active ? 'filled' : 'outlined'}
                        data-testid={`user-status-${u.username}`}
                      />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(u.last_login)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {managed && (
                        <>
                          <Button size="small" onClick={() => setPwUser(u)}>
                            Reset password
                          </Button>
                          <Button size="small" color={u.is_active ? 'error' : 'primary'} onClick={() => toggleActive(u)} data-testid={`toggle-access-${u.username}`}>
                            {u.is_active ? 'Remove access' : 'Restore access'}
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(u) => {
          setCreateOpen(false)
          queryClient.invalidateQueries({ queryKey: ['users'] })
          setToast({ severity: 'success', message: `User ${u.username} created as ${u.role}.` })
        }}
      />
      <PasswordDialog
        user={pwUser}
        onClose={() => setPwUser(null)}
        onDone={(message) => {
          setPwUser(null)
          setToast({ severity: 'success', message })
        }}
      />
      <Snackbar open={Boolean(toast)} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} data-testid="toast">
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  )
}
