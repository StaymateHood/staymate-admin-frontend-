import { createContext, useContext, useState } from 'react'

// API role (e.g. "super_admin") -> panel role label used across the app.
const ROLE_MAP = {
  super_admin: 'Super admin',
  superadmin: 'Super admin',
  operations: 'Operations',
  operation: 'Operations',
  ops: 'Operations',
  support: 'Support',
  finance: 'Finance',
  accounts: 'Finance',
}

export const roleLabel = (apiRole) => ROLE_MAP[String(apiRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_')] || null

// Where each role lands right after signing in.
export const ROLE_HOME = {
  'Super admin': '/',
  Operations: '/pgs',
  Support: '/support',
  Finance: '/subscriptions',
}

// Which sidebar items each role can open. Super admin sees everything.
export const ROLE_ACCESS = {
  'Super admin': '*',
  Operations: ['overview', 'pgs', 'owners', 'tenants', 'leads', 'reviews', 'owner-health', 'demand', 'verification', 'fraud', 'partners'],
  Support: ['overview', 'pgs', 'owners', 'tenants', 'reviews', 'support', 'partners', 'broadcasts'],
  Finance: ['overview', 'owners', 'subscriptions', 'rent', 'sales', 'audit'],
}

export const canAccess = (user, key) => {
  const access = ROLE_ACCESS[user?.role]
  return access === '*' || (access || []).includes(key)
}

// Reads the "exp" claim from a JWT, if there is one.
function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

const AuthContext = createContext(null)
const KEY = 'urnest-admin-session'

function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (!s?.token || !ROLE_ACCESS[s.role]) return null
    const exp = tokenExpiry(s.token)
    if (exp && exp < Date.now()) {
      localStorage.removeItem(KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadSession)

  // Called with the verify_otp_phone.php response.
  const startSession = (data) => {
    const role = roleLabel(data.role)
    if (!role) throw new Error(`Your account role "${data.role}" does not have an admin panel yet.`)
    const session = {
      token: data.token,
      phone: data.phone,
      apiRole: data.role,
      role,
      name: data.name || role,
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(session))
    } catch {}
    setUser(session)
    return session
  }

  const logout = () => {
    try {
      localStorage.removeItem(KEY)
    } catch {}
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, startSession, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
