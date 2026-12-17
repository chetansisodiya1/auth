import { useEffect, useState } from 'react'
import { Dialog as Drawer } from 'radix-ui'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router'
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Blocks,
  ChevronRight,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  Monitor,
  PanelLeft,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import type { Account } from '@/lib/contracts'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { AuthFrame, Intro } from '@/auth/layout'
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
    <>
      <div className="guest-tools">
        <Tools />
      </div>
      <AuthFrame
        footer={
          <Link className="inline-link inline-flex items-center gap-2" to="/dashboard">
            <ArrowLeft size={15} /> Back to account
          </Link>
        }
      >
        <Intro icon={ShieldCheck} title="Unlock admin panel">
          Verify as <b>{user.email}</b>.<br />
          Admin access lasts 15 minutes.
        </Intro>
        <ProofForm
          label="Unlock admin panel"
          onConfirm={async (code) => update(await send('/account/admin/unlock', { code }))}
        />
      </AuthFrame>
    </>
  )
}

function Navigation({ user, close }: { user: Account; close?: () => void }) {
  return (
    <>
      <div className="ad-brand">
        <Link to="/admin" aria-label="Admin overview" onClick={close}>
          <Monogram size={35} />
        </Link>
        {close && (
          <Drawer.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close navigation">
              <X size={18} />
            </Button>
          </Drawer.Close>
        )}
      </div>
      <nav aria-label="Administration">
        {sections.map(({ path, title, icon: Icon }) => (
          <NavLink key={path} to={path} end={path === '/admin'} onClick={close}>
            <Icon size={17} strokeWidth={1.8} />
            {title}
          </NavLink>
        ))}
      </nav>
      {close && user.adminUntil && <LockTimer until={user.adminUntil} />}
      <div className="ad-me">
        <Link to="/dashboard" onClick={close}>
          <span className="ad-avatar">
            {user.avatar ? <img alt="" src={user.avatar} /> : initials(user.name)}
          </span>
          <span className="min-w-0">
            <strong>{user.name}</strong>
            <small>Back to account</small>
          </span>
          <ArrowUpRight size={15} />
        </Link>
      </div>
    </>
  )
}

function MobileNavigation({ user }: { user: Account }) {
  const [open, setOpen] = useState(false)
  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Drawer.Trigger className="ad-menu" aria-label="Open navigation">
        <Menu size={19} />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="dialog-overlay fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" />
        <Drawer.Content aria-describedby={undefined} className="ad-sidebar ad-drawer">
          <Drawer.Title className="sr-only">Admin navigation</Drawer.Title>
          <Navigation user={user} close={() => setOpen(false)} />
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

function LockTimer({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((until - now) / 1000))
  const time = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return (
    <span className="ad-lock-time">
      Locks in <span role="timer">{time}</span>
    </span>
  )
}

function Console({ user }: { user: Account }) {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const { update, send } = useSession()
  const action = useAction()
  const item = sections.find(
    (s) =>
      s.path === location.pathname ||
      (s.path !== '/admin' && location.pathname.startsWith(s.path + '/')),
  )
  return (
    <div className="ad-shell" data-collapsed={collapsed}>
      <aside className="ad-sidebar" id="admin-sections">
        <Navigation user={user} />
      </aside>
      <div className="ad-workspace">
        <header className="ad-top">
          <div className="ad-trail">
            <MobileNavigation user={user} />
            <button
              type="button"
              className="ad-collapse"
              aria-expanded={!collapsed}
              aria-controls="admin-sections"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft size={17} />
            </button>
            <Link to="/admin">Admin</Link>
            <ChevronRight size={13} />
            <strong>{item?.title}</strong>
          </div>
          <div className="ad-tools">
            <Tools />
            {user.adminUntil && <LockTimer until={user.adminUntil} />}
            <Button
              className="h-8 gap-1.5 rounded-lg px-3 text-[13px]"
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
        <main className="ad-main" key={location.key}>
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
