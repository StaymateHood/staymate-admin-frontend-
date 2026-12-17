import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ROLE_HOME, canAccess, useAuth } from './auth.jsx'
import Layout from './components/Layout.jsx'
import { ALL_ITEMS } from './nav.js'
import Login from './pages/Login.jsx'
import VerifyOtp from './pages/VerifyOtp.jsx'
import Overview from './pages/Overview.jsx'
import PGs from './pages/PGs.jsx'
import Owners from './pages/Owners.jsx'
import Tenants from './pages/Tenants.jsx'
import Leads from './pages/Leads.jsx'
import Reviews from './pages/Reviews.jsx'
import Rent from './pages/Rent.jsx'
import OwnerHealth from './pages/OwnerHealth.jsx'
import AuditLog from './pages/AuditLog.jsx'
import Subscriptions from './pages/Subscriptions.jsx'
import Partners from './pages/Partners.jsx'
import Verification from './pages/Verification.jsx'
import Support from './pages/Support.jsx'
import Placeholder from './pages/Placeholder.jsx'

const PAGES = { overview: Overview, pgs: PGs, owners: Owners, tenants: Tenants, leads: Leads, reviews: Reviews, rent: Rent, 'owner-health': OwnerHealth, audit: AuditLog, subscriptions: Subscriptions, partners: Partners, verification: Verification, support: Support }

function RequireAuth({ children }) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function Guard({ item }) {
  const { user } = useAuth()
  if (!canAccess(user, item.key)) return <Navigate to="/" replace />
  const Page = PAGES[item.key] || Placeholder
  return <Page item={item} />
}

export default function App() {
  const { user } = useAuth()
  const home = user ? ROLE_HOME[user.role] || '/' : null
  return (
    <Routes>
      <Route path="/login" element={home ? <Navigate to={home} replace /> : <Login />} />
      <Route path="/login/verify" element={home ? <Navigate to={home} replace /> : <VerifyOtp />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        {ALL_ITEMS.map((item) =>
          item.to === '/' ? (
            <Route key={item.key} index element={<Guard item={item} />} />
          ) : (
            <Route key={item.key} path={item.to.slice(1)} element={<Guard item={item} />} />
          ),
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
