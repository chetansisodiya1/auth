import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChevronRight,
  KeyRound,
  LayoutGrid,
  Link2,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Monitor,
  Pencil,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import type { Account } from '@/lib/contracts'
import { GitHubIcon, GoogleIcon, Monogram } from '@/components/marks'
import { Halo } from '@/components/identity'
import { Button } from '@/components/ui/button'
import { Tools } from '@/components/tools'
import { FormError } from '@/components/fields'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import { dateLabel, signInTime } from './format'
import { Avatar, Row, Section } from './rows'
import { EditProfile, PasswordDialog, SignOutDialog } from './dialogs'
import { AuthenticatorDialog } from './authenticator'
import { ConnectedAccounts } from './connected-accounts'
import { AccountId, AccountIdentity } from './admin-setup'
import './account.css'

type Panel = 'profile' | 'password' | 'sign-out' | 'setup' | 'disable' | 'regenerate'

export default function AccountPage({
  user,
  security = false,
}: {
  user: Account
  security?: boolean
}) {
  const { send, finish } = useSession()
  const action = useAction()
  const staff = user.role === 'ADMIN'

  return (
    <div className="account-shell">
      <header className="account-header">
        <div className="account-bar">
          <Link to="/dashboard" aria-label="Account overview">
            <Monogram size={36} />
          </Link>
          <nav className="tabs" aria-label="Account">
            <NavLink to="/dashboard">Overview</NavLink>
            <NavLink to="/security">Security</NavLink>
            {staff && (
              <NavLink to="/admin">
                Admin panel <ArrowUpRight size={14} />
              </NavLink>
            )}
          </nav>
          <div className="account-tools">
            <Tools />
            <button
              type="button"
              className="inline-link inline-flex items-center gap-[7px] font-medium"
              disabled={action.pending}
              onClick={() => action.run(async () => finish(await send('/auth/logout', {})))}
            >
              {action.pending ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <LogOut size={15} />
              )}
              Sign out
            </button>
          </div>
        </div>
      </header>
      <AccountContent
        key={security ? 'security' : 'overview'}
        user={user}
        security={security}
        error={action.error}
      />
    </div>
  )
}

function AccountContent({
  user,
  security,
  error,
}: {
  user: Account
  security: boolean
  error: string
}) {
  const [panel, setPanel] = useState<Panel>()
  const close = () => setPanel(undefined)
  const { lastSignIn, twoFactor, recoveryCodesRemaining } = user
  const time = signInTime(lastSignIn.at)
  const staff = user.role === 'ADMIN'
  const manage = () => setPanel(twoFactor ? 'disable' : 'setup')

  return (
    <>
      <main className={security ? 'account security' : 'account'}>
        <FormError message={error} />
        {security ? (
          <>
            <h1 className="sr-only">Security</h1>
            <Section title="Sign-in methods" id="methods">
              <Row
                title="Password"
                icon={LockKeyhole}
                action={{
                  label: user.passwordChangedAt ? 'Change password' : 'Set password',
                  onClick: () => setPanel('password'),
                }}
              >
                {user.passwordChangedAt
                  ? 'Last changed ' + dateLabel(user.passwordChangedAt)
                  : 'No password set'}
              </Row>
              <Row
                title="Authenticator app"
                icon={Smartphone}
                status={twoFactor ? 'On' : undefined}
                action={
                  staff && twoFactor
                    ? undefined
                    : { label: twoFactor ? 'Manage' : 'Set up', onClick: manage }
                }
              >
                {staff ? (
                  'Required for administrator access.'
                ) : (
                  <>
                    <span className="desktop-label">Use a 6-digit code when signing in.</span>
                    <span className="mobile-label">Two-step verification</span>
                  </>
                )}
              </Row>
              <Row
                title="Recovery codes"
                icon={KeyRound}
                action={
                  twoFactor
                    ? { label: 'Regenerate', onClick: () => setPanel('regenerate') }
                    : undefined
                }
              >
                {twoFactor
                  ? recoveryCodesRemaining +
                    ' unused ' +
                    (recoveryCodesRemaining === 1 ? 'code' : 'codes') +
                    ' remaining'
                  : 'Set up an authenticator app first.'}
              </Row>
            </Section>
            <ConnectedAccounts user={user} />
            <Section title="Sessions" id="sessions">
              <Row title={lastSignIn.device} icon={Monitor} status="This device">
                {time}
              </Row>
              <Row
                title={
                  <>
                    <span className="desktop-label">All sessions</span>
                    <span className="mobile-label text-destructive">Sign out everywhere</span>
                  </>
                }
                icon={LogOut}
                action={{
                  label: 'Sign out everywhere',
                  onClick: () => setPanel('sign-out'),
                  danger: true,
                }}
              >
                Includes your current session.
              </Row>
            </Section>
            <AccountIdentity user={user} />
          </>
        ) : (
          <>
            <div className="panel profile-card">
              <div className="person">
                <div className="profile-watermark" aria-hidden="true">
                  <Halo />
                  <Monogram size={64} />
                </div>
                <Avatar {...user} />
                <div className="profile-meta">
                  <h1>{user.name}</h1>
                  <div className="contact">
                    <span>{user.email}</span>
                    <BadgeCheck
                      size={18}
                      role="img"
                      aria-label="Verified email"
                      className="text-success"
                    />
                  </div>
                </div>
              </div>
              <div className="profile-band">
                {user.id && <AccountId id={user.id} compact />}
                <Button size="sm" variant="outline" onClick={() => setPanel('profile')}>
                  <Pencil size={14} /> Edit profile
                </Button>
              </div>
            </div>
            <Section
              title="Sign-in & security"
              aside={
                <Link to="/security" className="inline-link inline-flex items-center gap-2">
                  Manage <ArrowRight size={15} />
                </Link>
              }
            >
              <Row
                to="/security#methods"
                title="Two-step verification"
                icon={ShieldCheck}
                status={twoFactor ? 'On' : 'Off'}
              >
                {twoFactor ? (
                  <>
                    Authenticator app
                    <span className="desktop-label">
                      {' '}
                      · {recoveryCodesRemaining} recovery{' '}
                      {recoveryCodesRemaining === 1 ? 'code' : 'codes'} left
                    </span>
                  </>
                ) : (
                  'Set up an authenticator app.'
                )}
              </Row>
              {user.providers && user.providers.length > 0 && (
                <Row
                  to="/security#connections"
                  title="Connected accounts"
                  icon={Link2}
                  detail={
                    <span className="provider-pair" aria-hidden="true">
                      {user.providers.map(
                        ({ id, linked }) =>
                          linked &&
                          (id === 'google' ? <GoogleIcon key={id} /> : <GitHubIcon key={id} />),
                      )}
                    </span>
                  }
                >
                  {user.providers
                    .map(
                      ({ id, linked }) =>
                        (id === 'google' ? 'Google' : 'GitHub') +
                        (linked ? ' linked' : ' available'),
                    )
                    .join(' · ')}
                </Row>
              )}
              <Row
                title="Last sign-in"
                icon={Monitor}
                detail={
                  <Link
                    to="/security#sessions"
                    className="session-link"
                    title="Manage sessions"
                    aria-label="Manage sessions"
                  >
                    <ChevronRight size={17} />
                  </Link>
                }
              >
                {lastSignIn.device} · {time}
              </Row>
            </Section>
            {staff && (
              <Section title="Administration">
                <Row to="/admin" title="Admin panel" icon={LayoutGrid}>
                  Manage users, applications and active sessions.
                </Row>
              </Section>
            )}
          </>
        )}
      </main>
      {panel === 'profile' && <EditProfile user={user} onClose={close} />}
      {panel === 'password' && (
        <PasswordDialog hasPassword={Boolean(user.passwordChangedAt)} onClose={close} />
      )}
      {panel === 'sign-out' && <SignOutDialog onClose={close} />}
      {(panel === 'setup' || panel === 'disable' || panel === 'regenerate') && (
        <AuthenticatorDialog mode={panel} onClose={close} />
      )}
    </>
  )
}
