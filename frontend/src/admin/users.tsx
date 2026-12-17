import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  Ban,
  Check,
  ChevronRight,
  LockKeyhole,
  LogOut,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldMinus,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSession } from '@/lib/session'
import { initials } from '@/account/format'
import type { LoginSession, Page, Person, UserAction } from './types'
import { Badge, ConfirmAction, CopyValue, Empty, PageTitle, Pager, Resource, When } from './common'

function Roles({ person: p }: { person: Person }) {
  return (
    <div className="ad-tags">
      {p.role === 'ADMIN' && <Badge>Admin</Badge>}
      <Badge tone={p.enabled ? 'good' : 'bad'}>{p.enabled ? 'Active' : 'Blocked'}</Badge>
    </div>
  )
}

function Methods({ person: p }: { person: Person }) {
  return (
    <>
      {[p.google && 'Google', p.github && 'GitHub', p.password && 'Password']
        .filter(Boolean)
        .join(' · ') || '—'}
    </>
  )
}

export function UsersPage() {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(input.trim())
      setPage(1)
    }, 250)
    return () => window.clearTimeout(t)
  }, [input])
  return (
    <>
      <PageTitle
        title="Users"
        description="Select an account to manage admin access, review sign-in methods and revoke sessions."
      />
      <div className="ad-filters">
        <label className="ad-search">
          <Search size={16} />
          <Input
            value={input}
            maxLength={254}
            placeholder="Search by name, email or ID"
            aria-label="Search users"
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <label className="ad-select">
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPage(1)
            }}
            aria-label="Filter users"
          >
            <option value="">All users</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
            <option value="staff">Administrators</option>
          </select>
        </label>
      </div>
      <section className="ad-card">
        <Resource<Page<Person>>
          path={'users?page=' + page + '&status=' + filter + '&q=' + encodeURIComponent(query)}
        >
          {(data) => (
            <>
              {!data.items.length ? (
                <Empty icon={Users} title="No matching users">
                  <p>Try a different name, email or filter.</p>
                </Empty>
              ) : (
                <div className="ad-user-list">
                  <div aria-hidden className="ad-user-row ad-caption">
                    <span>Account</span>
                    <span>Sign-in methods</span>
                    <span>Last sign-in</span>
                    <span>Status</span>
                  </div>
                  {data.items.map((person) => (
                    <Link key={person.id} to={'/admin/users/' + person.id} className="ad-user-row">
                      <span className="ad-person">
                        <span className="ad-avatar">{initials(person.name)}</span>
                        <span>
                          <strong>{person.name}</strong>
                          <small>{person.email}</small>
                        </span>
                      </span>
                      <span className="ad-row-meta">
                        <Methods person={person} />
                      </span>
                      <span className="ad-row-meta">
                        <When value={person.lastLoginAt} />
                      </span>
                      <Roles person={person} />
                      <ChevronRight size={15} />
                    </Link>
                  ))}
                </div>
              )}
              <Pager page={data} onPage={setPage} />
            </>
          )}
        </Resource>
      </section>
    </>
  )
}

const actions: Record<
  UserAction,
  { label: string; icon: LucideIcon; danger: boolean; detail: string }
> = {
  BLOCK: {
    label: 'Block account',
    icon: Ban,
    danger: true,
    detail:
      'End their Chetqn sessions and prevent new sign-ins. Their account data will be preserved.',
  },
  UNBLOCK: {
    label: 'Unblock account',
    icon: Check,
    danger: false,
    detail: 'Allow this account to sign in again.',
  },
  SIGN_OUT: {
    label: 'Sign out everywhere',
    icon: LogOut,
    danger: true,
    detail: 'End all their Chetqn sessions. Independent app sessions may stay active.',
  },
  PROMOTE: {
    label: 'Grant admin access',
    icon: ShieldCheck,
    danger: false,
    detail:
      'This user will have full admin access, including the ability to remove your admin access. They must sign in again. Confirm with your own authenticator.',
  },
  DEMOTE: {
    label: 'Remove admin access',
    icon: ShieldMinus,
    danger: true,
    detail: 'Return this administrator to a regular user and sign them out.',
  },
}

function Manage({ person: p, reload }: { person: Person; reload: () => void }) {
  const { session, send, notify } = useSession()
  const [choice, setChoice] = useState<UserAction>()
  const self = session.user?.id === p.id
  const visibleActions: UserAction[] = []
  if (!self && session.user?.role === 'ADMIN') {
    if (p.enabled) visibleActions.push('SIGN_OUT')
    if (p.role === 'USER') visibleActions.push(p.enabled ? 'BLOCK' : 'UNBLOCK')
    visibleActions.push(p.role === 'ADMIN' ? 'DEMOTE' : 'PROMOTE')
  }
  const grantLocked = visibleActions.includes('PROMOTE') && (!p.enabled || !p.twoFactor)
  return (
    <section className="ad-card">
      <h2>Manage access</h2>
      {self ? (
        <p className="ad-sub">
          Manage your own sign-in methods and sessions in{' '}
          <Link className="ad-text-link" to="/security">
            Security
          </Link>
          .
        </p>
      ) : !visibleActions.length ? (
        <p className="ad-sub">This account is protected from changes by your role.</p>
      ) : (
        <>
          <div className="ad-action-list">
            {visibleActions.map((key) => {
              const { label, danger, icon: Icon } = actions[key]
              const disabled = key === 'PROMOTE' && grantLocked
              return (
                <button
                  className={danger ? 'danger' : ''}
                  key={key}
                  disabled={disabled}
                  aria-describedby={disabled ? 'grant-admin-requirements' : undefined}
                  onClick={() => setChoice(key)}
                >
                  <Icon size={16} />
                  {label}
                  {disabled ? <LockKeyhole size={14} /> : <ChevronRight size={14} />}
                </button>
              )
            })}
          </div>
          {grantLocked && (
            <>
              <p className="ad-sub" id="grant-admin-requirements">
                {p.enabled ? (
                  <>
                    Ask this user to open <strong>Security → Authenticator app → Set up</strong> in
                    their account. Once they finish, check again.
                  </>
                ) : (
                  'Unblock this account before granting admin access.'
                )}
              </p>
              {p.enabled && (
                <button type="button" className="ad-text-link" onClick={reload}>
                  <RefreshCw size={13} />
                  Check again
                </button>
              )}
            </>
          )}
        </>
      )}
      {choice && (
        <ConfirmAction
          title={actions[choice].label + '?'}
          danger={actions[choice].danger}
          label={actions[choice].label}
          description={
            <>
              <strong className="break-all">{p.email}</strong>
              <br />
              {actions[choice].detail}
            </>
          }
          onCancel={() => setChoice(undefined)}
          onConfirm={async (code) => {
            await send(`/admin/users/${p.id}`, { action: choice, code })
            setChoice(undefined)
            notify('Account access updated.')
            reload()
          }}
        />
      )}
    </section>
  )
}

export function UserDetail() {
  const { id } = useParams()
  return (
    <Resource<Person> path={'users/' + encodeURIComponent(id || '')}>
      {(p, reload) => (
        <>
          <PageTitle
            title={p.name}
            description={p.email}
            back={{ path: '/admin/users', label: 'All users' }}
          >
            <Roles person={p} />
          </PageTitle>
          <div className="ad-grid">
            <section className="ad-card">
              <h2>Account details</h2>
              <dl className="ad-facts">
                <div>
                  <dt>Created</dt>
                  <dd>
                    <When value={p.createdAt} />
                  </dd>
                </div>
                <div>
                  <dt>Last sign-in</dt>
                  <dd>
                    <When value={p.lastLoginAt} />
                  </dd>
                </div>
                <div>
                  <dt>Sign-in methods</dt>
                  <dd>
                    <Methods person={p} />
                  </dd>
                </div>
                <div>
                  <dt>Authenticator</dt>
                  <dd>{p.twoFactor ? 'Enabled' : 'Off'}</dd>
                </div>
                <div>
                  <dt>Active sessions</dt>
                  <dd>{p.sessions}</dd>
                </div>
              </dl>
              <CopyValue label="Account ID" value={p.id} />
            </section>
            <Manage person={p} reload={reload} />
          </div>
          <Sessions userId={p.id} onChange={reload} />
        </>
      )}
    </Resource>
  )
}

function Sessions({ userId, onChange }: { userId?: string; onChange?: () => void }) {
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<LoginSession>()
  const { send, notify } = useSession()
  return (
    <section className="ad-card">
      {userId && <h2 className="mb-3">Active sessions</h2>}
      <Resource<Page<LoginSession>>
        path={'sessions?page=' + page + (userId ? '&userId=' + userId : '')}
      >
        {(data, reload) => (
          <>
            {!data.items.length && <Empty title="No active sessions" icon={Monitor} />}
            {data.items.map((row) => {
              const Icon = /iPhone|Android|iPad/.test(row.device) ? Smartphone : Monitor
              return (
                <div className="ad-session" key={row.id}>
                  <span className="ad-symbol">
                    <Icon size={18} />
                  </span>
                  <div>
                    <strong>{row.device}</strong>
                    {!userId && (
                      <p>
                        <Link to={'/admin/users/' + row.userId}>{row.email}</Link>
                      </p>
                    )}
                    <p>
                      Signed in <When value={row.startedAt} />
                    </p>
                  </div>
                  <div>
                    <small>Last active</small>
                    <When value={row.lastAccessAt} />
                  </div>
                  {row.current ? (
                    <Badge tone="good">This session</Badge>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setTarget(row)}>
                      Revoke
                    </Button>
                  )}
                </div>
              )
            })}
            <Pager page={data} onPage={setPage} />
            {target && (
              <ConfirmAction
                title="Revoke this session?"
                label="Revoke session"
                danger
                description={
                  <>
                    Sign <strong className="break-all">{target.email}</strong> out of Chetqn Auth on{' '}
                    {target.device}.
                  </>
                }
                onCancel={() => setTarget(undefined)}
                onConfirm={async (code) => {
                  await send(`/admin/sessions/${target.id}/revoke`, { code })
                  setTarget(undefined)
                  notify('Session revoked.')
                  if (onChange) onChange()
                  else reload()
                }}
              />
            )}
          </>
        )}
      </Resource>
    </section>
  )
}

export function SessionsPage() {
  return (
    <>
      <PageTitle
        title="Active sessions"
        description="Signed-in browsers with a valid Chetqn session. Last active shows the latest request."
      />
      <Sessions />
    </>
  )
}
