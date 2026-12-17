import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router'
import {
  Activity,
  ArrowLeft,
  Blocks,
  ChevronLeft,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  Monitor,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import type { Account } from '@/lib/contracts'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { Button } from '@/components/ui/button'
import { Tools } from '@/components/tools'
import { FormError } from '@/components/fields'
import { Monogram } from '@/components/marks'
import { initials } from '@/account/format'
import { ProofForm } from './common'
import { Overview, ActivityPage, SettingsPage } from './overview'
import { UsersPage, UserDetail, SessionsPage } from './users'
import { ApplicationsPage, AppDetail, RegistrationPage } from './applications'
import './admin.css'

const sections = [
  { path: '/admin', title: 'Overview', icon: LayoutDashboard },
  { path: '/admin/users', title: 'Users', icon: Users },
  { path: '/admin/applications', title: 'Applications', icon: Blocks },
  { path: '/admin/sessions', title: 'Active sessions', icon: Monitor },
  { path: '/admin/activity', title: 'Activity', icon: Activity },
  { path: '/admin/settings', title: 'Settings', icon: Settings2 },
]

function Unlock({ user }: { user: Account }) {
  const { send, update } = useSession()
  return (
    <main className="auth-layout">
      <div className="panel w-full max-w-[408px]">
        <div className="mb-6 flex items-center justify-between">
          <Monogram size={34} />
          <Tools />
        </div>
        <h1 className="text-[23px] font-semibold tracking-tight">Unlock admin panel</h1>
        <p className="mt-2 text-sm break-words text-muted-foreground">
          Verify your identity as <strong>{user.email}</strong>. Access lasts 15 minutes.
        </p>
        <ProofForm
          label="Unlock admin panel"
          onConfirm={async (code) => update(await send('/account/admin/unlock', { code }))}
        />
      </div>
      <Link className="ad-back mt-6" to="/dashboard">
        <ArrowLeft size={14} />
        Back to account
      </Link>
    </main>
  )
}

function Console({ user }: { user: Account }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const { update, send } = useSession()
  const action = useAction()
  const item = sections.find(
    (s) =>
      s.path === location.pathname ||
      (s.path !== '/admin' && location.pathname.startsWith(s.path + '/')),
  )
  return (
    <div className="ad-shell">
      <aside className="ad-sidebar">
        <div className="ad-brand">
          <Link to="/admin">
            <Monogram size={30} />
            <span>Chetqn Auth</span>
          </Link>
          <Button
            className="ad-toggle"
            size="icon"
            variant="outline"
            type="button"
            aria-expanded={open}
            aria-controls="admin-sections"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </Button>
        </div>
        <div id="admin-sections" className={open ? 'ad-sections open' : 'ad-sections'}>
          <nav aria-label="Administration">
            <p className="ad-caption">Administration</p>
            {sections.map(({ path, title, icon: Icon }) => (
              <NavLink key={path} to={path} end={path === '/admin'} onClick={() => setOpen(false)}>
                <Icon size={17} strokeWidth={1.8} />
                {title}
              </NavLink>
            ))}
          </nav>
          <div className="ad-me">
            <Link to="/dashboard" aria-label="Back to account">
              <span className="ad-avatar">{initials(user.name)}</span>
              <span>
                <strong>{user.name}</strong>
                <small>Administrator</small>
              </span>
              <ChevronLeft size={15} />
            </Link>
          </div>
        </div>
      </aside>
      <div className="ad-workspace">
        <header className="ad-top">
          <div>
            <ShieldCheck size={16} />
            <Link to="/admin">Admin</Link>
            <span>/</span>
            <strong>{item?.title}</strong>
          </div>
          <div>
            <Tools />
            <Button
              size="sm"
              variant="outline"
              aria-label="Lock admin panel"
              onClick={() => action.run(async () => update(await send('/account/admin/lock', {})))}
              busy={action.pending}
            >
              <LockKeyhole size={14} />
              Lock
            </Button>
          </div>
        </header>
        <main className="ad-main">
          <FormError message={action.error} />
          <Routes>
            <Route index element={<Overview />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserDetail />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="applications/new" element={<RegistrationPage />} />
            <Route path="applications/:id" element={<AppDetail />} />
            <Route path="applications/:id/edit" element={<RegistrationPage />} />
            <Route path="sessions" element={<SessionsPage />} />
            <Route path="activity" element={<ActivityPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default function AdminPage({ user }: { user: Account }) {
  const { refresh } = useSession()
  const until = user.adminUntil
  const [expired, setExpired] = useState<number>()
  useEffect(() => {
    if (!until) return
    const timeout = window.setTimeout(
      () => {
        setExpired(until)
        void refresh()
      },
      Math.max(0, until - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [until, refresh])
  if (user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />
  return until && until !== expired ? <Console user={user} /> : <Unlock user={user} />
}
