import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom'
import { AppBar, Box, Button, Chip, Container, Tab, Tabs, Toolbar, Typography } from '@mui/material'
import WarehouseIcon from '@mui/icons-material/Warehouse'
import LogoutIcon from '@mui/icons-material/Logout'
import { can, useAuth } from '../auth/AuthContext'

export default function Layout() {
  const { user, logout } = useAuth()
  const location = useLocation()

  const tabs = [
    { to: '/', label: 'Warehouse map', show: true },
    { to: '/shuttle', label: 'Shuttle', show: true },
    { to: '/dashboard', label: 'Dashboard', show: can.viewDashboard(user?.role) },
    { to: '/users', label: 'Users', show: can.manageUsers(user?.role) },
  ].filter((t) => t.show)
  const current = tabs.find((t) => t.to === location.pathname)?.to ?? false

  return (
    <Box sx={{ minHeight: '100vh' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          <WarehouseIcon />
          <Typography variant="h6" component="h1" sx={{ flexGrow: 1, fontSize: { xs: 16, sm: 20 } }} noWrap>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              Warehouse Manager
            </Box>
          </Typography>
          <Chip
            data-testid="current-user"
            label={`${user?.username} · ${user?.role}`}
            size="small"
            sx={{ bgcolor: 'rgba(255,255,255,0.15)', color: 'inherit', maxWidth: { xs: 140, sm: 'none' } }}
          />
          <Button color="inherit" onClick={logout} startIcon={<LogoutIcon />} aria-label="Log out">
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              Log out
            </Box>
          </Button>
        </Toolbar>
        <Tabs
          value={current}
          variant="scrollable"
          scrollButtons="auto"
          textColor="inherit"
          TabIndicatorProps={{ style: { backgroundColor: '#fff' } }}
          aria-label="Main navigation"
        >
          {tabs.map((t) => (
            <Tab key={t.to} label={t.label} value={t.to} component={RouterLink} to={t.to} />
          ))}
        </Tabs>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: { xs: 2, sm: 3 }, px: { xs: 2, sm: 3 } }}>
        <Outlet />
      </Container>
    </Box>
  )
}
