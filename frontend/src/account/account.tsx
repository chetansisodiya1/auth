import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import {
  ArrowRight,
  CircleCheck,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Monitor,
  Pencil,
  ShieldCheck,
  Smartphone,
  TableCellsSplit,
} from 'lucide-react'
import type { Account } from '@/lib/contracts'
import { Monogram } from '@/components/marks'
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
import { AccountIdentity } from './admin-setup'
import './account.css'

type Panel = 'profile' | 'password' | 'sign-out' | 'setup' | 'disable' | 'regenerate'

export default function AccountPage({
  user,
  security = false,
}: {
  user: Account
  security?: boolean
}) {
  const [panel, setPanel] = useState<Panel>()
  const { send, finish } = useSession()
  const action = useAction()
  const close = () => setPanel(undefined)
  const { lastSignIn, twoFactor, recoveryCodesRemaining } = user
  const time = signInTime(lastSignIn.at)
  const staff = user.role === 'ADMIN'
  const manage = () => setPanel(twoFactor ? 'disable' : 'setup')

  return (
    <main className="account">
      <header className="flex h-[33px] items-center justify-between">
        <Link to="/dashboard" aria-label="Account overview">
          <Monogram size={33} />
        </Link>
        <div className="flex items-center">
          <Tools />
          <button
            type="button"
            className="inline-link inline-flex items-center gap-[7px] text-[14px] tracking-[-.14px] text-muted-foreground"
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
      </header>
      <nav className="tabs" aria-label="Account">
        <NavLink to="/dashboard">Overview</NavLink>
        <NavLink to="/security">Security</NavLink>
        {staff && <NavLink to="/admin">Admin panel</NavLink>}
      </nav>
      <FormError message={action.error} />
      {security ? (
        <>
          <h1 className="sr-only">Security</h1>
          <Section title="Sign-in methods">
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
              icon={TableCellsSplit}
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
          <AccountIdentity user={user} />
          <Section title="Sessions" id="sessions">
            <Row title={lastSignIn.device} icon={Monitor} status="This device">
              {time}
            </Row>
            <Row
              title={
                <>
                  <span className="desktop-label">All sessions</span>
                  <span className="mobile-label text-destructive">Sign out of all devices</span>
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
        </>
      ) : (
        <>
          <div className="panel person">
            <Avatar {...user} />
            <div className="min-w-0 flex-1">
              <h1>{user.name}</h1>
              <div className="contact">
                <span>{user.email}</span>
                <CircleCheck
                  size={14}
                  role="img"
                  aria-label="Verified email"
                  className="text-success"
                />
              </div>
            </div>
            <Button
              className="mini"
              size="sm"
              variant="outline"
              aria-label="Edit profile"
              onClick={() => setPanel('profile')}
            >
              <Pencil size={14} />
              <span className="desktop-label">Edit profile</span>
            </Button>
          </div>
          <Section title="Account">
            {staff && (
              <Row to="/admin" title="Admin panel" icon={ShieldCheck} status="Admin">
                Manage users and applications.
              </Row>
            )}
            <Row to="/security" title="Sign-in & security" icon={ShieldCheck}>
              <span className="desktop-label">Manage your password and two-step verification.</span>
              <span className="mobile-label">
                Two-step verification is {twoFactor ? 'on' : 'off'}.
              </span>
            </Row>
            <Row title="Last sign-in" icon={Monitor}>
              {lastSignIn.device}
              <span className="desktop-label"> · </span>
              <br className="mobile-label" />
              {time}
            </Row>
          </Section>
          <Link to="/security#sessions" className="link-out inline-link">
            Manage sessions <ArrowRight size={16} />
          </Link>
        </>
      )}
      {panel === 'profile' && <EditProfile user={user} onClose={close} />}
      {panel === 'password' && (
        <PasswordDialog hasPassword={Boolean(user.passwordChangedAt)} onClose={close} />
      )}
      {panel === 'sign-out' && <SignOutDialog onClose={close} />}
      {(panel === 'setup' || panel === 'disable' || panel === 'regenerate') && (
        <AuthenticatorDialog mode={panel} onClose={close} />
      )}
    </main>
  )
}
