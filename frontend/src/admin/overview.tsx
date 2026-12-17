import { useState } from 'react'
import { Link } from 'react-router'
import {
  Activity as ActivityIcon,
  ArrowRight,
  Ban,
  Blocks,
  CircleCheck,
  CircleX,
  History,
  Monitor,
  Plus,
  ShieldCheck,
  Smartphone,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GoogleIcon, GitHubIcon } from '@/components/marks'
import { Growth } from './growth'
import { Badge, CopyValue, Empty, PageTitle, Pager, Resource, When } from './common'
import type { Activity, OverviewData, Page } from './types'

const labels: Record<string, string> = {
  REGISTERED: 'Account created',
  SIGNED_IN: 'Signed in',
  SIGN_IN_FAILED: 'Sign-in failed',
  SIGNED_OUT: 'Signed out',
  SIGNED_OUT_ALL: 'Signed out everywhere',
  PASSWORD_RESET: 'Password reset',
  PASSWORD_CHANGED: 'Password changed',
  PROVIDER_LINKED: 'Sign-in method linked',
  MFA_ENABLED: 'Authenticator enabled',
  MFA_DISABLED: 'Authenticator disabled',
  MFA_REPLACED: 'Authenticator replaced',
  RECOVERY_REGENERATED: 'Recovery codes renewed',
  ADMIN_ACTIVATED: 'First admin activated',
  ADMIN_UNLOCKED: 'Admin panel unlocked',
  ADMIN_GRANTED: 'Admin access granted',
  ADMIN_REMOVED: 'Admin access removed',
  USER_BLOCKED: 'User blocked',
  USER_UNBLOCKED: 'User unblocked',
  SESSIONS_REVOKED: 'All sessions revoked',
  SESSION_REVOKED: 'Session revoked',
  APP_REGISTERED: 'Application registered',
  APP_UPDATED: 'Application updated',
  APP_DISABLED: 'Application disabled',
  APP_ENABLED: 'Application enabled',
  APP_SECRET_ROTATED: 'Client secret rotated',
  APP_SIGN_IN: 'Application sign-in',
}

function Events({ items }: { items: Activity[] }) {
  if (!items.length)
    return (
      <Empty icon={History} title="No activity found">
        <p>Account and application events appear here.</p>
      </Empty>
    )
  return (
    <ol className="ad-events">
      {items.map((event) => {
        const failed = event.type === 'SIGN_IN_FAILED'
        const Icon = failed
          ? CircleX
          : event.type.startsWith('APP_')
            ? Blocks
            : event.type === 'REGISTERED'
              ? UserRoundPlus
              : event.type === 'SIGNED_IN'
                ? CircleCheck
                : ShieldCheck
        return (
          <li key={event.id}>
            <span className={'ad-event-icon ' + (failed ? 'bad' : '')}>
              <Icon size={16} />
            </span>
            <strong>{labels[event.type] || 'Account activity'}</strong>
            <span className="ad-actor">{event.actor || 'Unidentified user'}</span>
            <span className="ad-event-detail">
              {[event.method, event.target].filter(Boolean).join(' · ')}
              {event.clientId && (
                <>
                  {(event.method || event.target) && ' · '}
                  <Link to={'/admin/applications/' + event.clientId}>{event.clientId}</Link>
                </>
              )}
            </span>
            <When value={event.at} compact />
          </li>
        )
      })}
    </ol>
  )
}

function Metric({
  label,
  value,
  icon: Icon,
  to,
}: {
  label: string
  value: number
  icon: LucideIcon
  to?: string
}) {
  const inner = (
    <>
      <div>
        <Icon size={16} />
        <span>{label}</span>
      </div>
      <strong>{value.toLocaleString()}</strong>
    </>
  )
  return to ? (
    <Link to={to} className="ad-metric">
      {inner}
    </Link>
  ) : (
    <div className="ad-metric">{inner}</div>
  )
}

export function Overview() {
  return (
    <>
      <PageTitle title="Overview">
        <Button asChild size="sm">
          <Link to="/admin/applications/new" aria-label="Register application">
            <Plus size={15} />
            <span>
              Register<span className="ad-wide"> application</span>
            </span>
          </Link>
        </Button>
      </PageTitle>
      <Resource<OverviewData> path="overview">
        {({ counts: c, growth, recent }) => (
          <>
            <div className="ad-card ad-metrics">
              <Metric icon={Users} label="Total users" value={c.users} to="/admin/users" />
              <Metric icon={UserRoundPlus} label="New today" value={c.today} />
              <Metric
                icon={Monitor}
                label="Active sessions"
                value={c.sessions}
                to="/admin/sessions"
              />
              <Metric
                icon={Blocks}
                label="Active apps"
                value={c.applications}
                to="/admin/applications"
              />
            </div>
            <div className="ad-grid ad-overview">
              <Growth days={growth} />
              <section className="ad-card">
                <div className="ad-card-title">
                  <h2>Account security</h2>
                  <ShieldCheck size={18} />
                </div>
                <dl className="ad-facts">
                  <div>
                    <dt>
                      <GoogleIcon /> Google linked
                    </dt>
                    <dd>{c.google}</dd>
                  </div>
                  <div>
                    <dt>
                      <GitHubIcon /> GitHub linked
                    </dt>
                    <dd>{c.github}</dd>
                  </div>
                  <div>
                    <dt>
                      <Smartphone size={16} /> Two-step enabled
                    </dt>
                    <dd>{c.twoFactor}</dd>
                  </div>
                  <div>
                    <dt>
                      <Ban size={16} /> Blocked users
                    </dt>
                    <dd>{c.blocked}</dd>
                  </div>
                </dl>
              </section>
            </div>
            <section className="ad-card">
              <div className="ad-card-title">
                <h2>Recent activity</h2>
                <Link to="/admin/activity">
                  View all <ArrowRight size={14} />
                </Link>
              </div>
              <Events items={recent} />
            </section>
          </>
        )}
      </Resource>
    </>
  )
}

export function ActivityPage() {
  const [page, setPage] = useState(1)
  const [type, setType] = useState('')
  return (
    <>
      <PageTitle
        title="Activity"
        description="Authentication and administrative events from the last 90 days."
      >
        <label className="ad-select">
          <ActivityIcon size={16} />
          <select
            aria-label="Filter by event"
            value={type}
            onChange={(e) => {
              setPage(1)
              setType(e.target.value)
            }}
          >
            <option value="">All events</option>
            {Object.entries(labels).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </PageTitle>
      <section className="ad-card">
        <Resource<Page<Activity>> path={'activity?page=' + page + '&type=' + type}>
          {(data) => (
            <>
              <Events items={data.items} />
              <Pager page={data} onPage={setPage} />
            </>
          )}
        </Resource>
      </section>
    </>
  )
}

export function SettingsPage() {
  return (
    <>
      <PageTitle title="Settings" description="Server configuration and security policies." />
      <Resource<OverviewData> path="overview">
        {(data) => (
          <div className="ad-grid">
            <section className="ad-card">
              <h2>OpenID Connect</h2>
              <CopyValue label="Issuer" value={data.issuer} />
              <CopyValue
                label="Discovery URL"
                value={data.issuer + '/.well-known/openid-configuration'}
              />
              <CopyValue label="Signing keys" value={data.issuer + '/oauth2/jwks'} />
            </section>
            <section className="ad-card">
              <h2>Services</h2>
              <p className="ad-sub">Credentials are managed privately on the server.</p>
              <dl className="ad-facts">
                <div>
                  <dt>
                    <GoogleIcon /> Google
                  </dt>
                  <dd>
                    <Badge tone={data.google ? 'good' : 'neutral'}>
                      {data.google ? 'Configured' : 'Off'}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt>
                    <GitHubIcon /> GitHub
                  </dt>
                  <dd>
                    <Badge tone={data.github ? 'good' : 'neutral'}>
                      {data.github ? 'Configured' : 'Off'}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt>Email delivery</dt>
                  <dd>{data.localMail ? 'Local inbox' : 'SMTP'}</dd>
                </div>
                <div>
                  <dt>Admin verification</dt>
                  <dd>15 minutes</dd>
                </div>
              </dl>
              <Link className="ad-text-link" to="/security">
                Personal security <ArrowRight size={14} />
              </Link>
            </section>
          </div>
        )}
      </Resource>
    </>
  )
}
