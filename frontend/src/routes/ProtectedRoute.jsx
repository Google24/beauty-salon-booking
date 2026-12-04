import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

function Loading() {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-6xl items-center justify-center px-5">
      <div className="flex items-center gap-3 text-sm text-[var(--color-muted)]">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-sand)] border-t-[var(--color-plum)]" />
        Проверка доступа...
      </div>
    </div>
  )
}

export function BookingAccess() {
  const { token, ready, user, canBrowseBooking } = useAuth()
  if (token && !ready) return <Loading />
  if (canBrowseBooking) return <Outlet />
  if (user?.is_superuser || user?.role === 'admin') return <Navigate to="/admin/bookings" replace />
  if (user?.role === 'master') return <Navigate to="/master/bookings" replace />
  return <Navigate to="/login" replace />
}

function ProtectedRoute({ adminOnly = false, requiredRole = null }) {
  const { token, user, ready } = useAuth()
  const location = useLocation()

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  if ((adminOnly || requiredRole) && !ready) {
    return <Loading />
  }

  if (adminOnly && user?.role !== 'admin' && !user?.is_superuser) {
    return <Navigate to="/" replace />
  }

  if (requiredRole && user?.role !== requiredRole) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export default ProtectedRoute
