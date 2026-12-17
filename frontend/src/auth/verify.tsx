import { useEffect, useState } from 'react'
import { Clock3, Fingerprint, KeyRound, MailCheck, Timer } from 'lucide-react'
import { Navigate } from 'react-router'
import { z } from 'zod'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { verificationCode } from '@/lib/validation'
import { CodeField, Submit } from '@/components/fields'
import { DemoFill, VerificationForm } from '@/components/verification'
import { AuthFrame, BackLink, Intro } from './layout'

function Resend({
  until,
  onResend,
  disabled,
}: {
  until: number
  onResend: () => void
  disabled: boolean
}) {
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => {
    if (!left) return
    const timer = window.setTimeout(() => setNow(Date.now()), 1000)
    return () => window.clearTimeout(timer)
  }, [left, now])
  return (
    <div className="mt-5 text-[13.5px]">
      <p className="mb-1 text-muted-foreground">No email yet? Check your spam folder.</p>
      <button
        type="button"
        className="inline-link inline-flex items-center gap-2 py-1 font-medium tabular-nums disabled:font-normal disabled:text-muted-foreground"
        disabled={disabled || left > 0}
        onClick={onResend}
      >
        <Timer size={16} />
        {left ? 'Resend code in ' + left + 's' : 'Resend code'}
      </button>
    </div>
  )
}

export function VerifyEmail() {
  const { session, send, finish, update, notify, authPath } = useSession()
  const challenge = session.challenge
  const [value, setValue] = useState('')
  const action = useAction()
  if (challenge?.step !== 'email') return <Navigate replace to={authPath('/sign-up')} />
  const expiry = challenge.expiresAt ? new Date(challenge.expiresAt) : null
  const resend = () =>
    action.run(async () => {
      const next = await send('/auth/resend', {})
      update(next)
      setValue('')
      notify('Use the code from your most recent email.')
    })
  return (
    <AuthFrame centered footer={<BackLink to="/sign-up">Change email address</BackLink>}>
      <form
        noValidate
        onSubmit={action.submit(z.object({ code: verificationCode }), async (data) =>
          finish(await send('/auth/verify-email', data)),
        )}
      >
        <Intro icon={MailCheck} title="Check your email">
          Enter the 6-digit code sent to
          <br />
          <b dir="ltr">{challenge.email}</b>
        </Intro>
        <CodeField action={action} value={value} onChange={setValue} />
        {expiry && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-muted-foreground">
            <Clock3 size={14} aria-hidden="true" />
            Code expires at
            <time className="font-medium text-foreground" dateTime={expiry.toISOString()}>
              {expiry.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </time>
          </p>
        )}
        <Submit action={action}>Verify email</Submit>
        <Resend
          key={challenge.resendAt}
          until={challenge.resendAt}
          onResend={resend}
          disabled={action.pending}
        />
        {session.demo && (
          <DemoFill
            code={challenge.demoCode}
            onFill={(code) => {
              action.clear()
              setValue(code)
            }}
          />
        )}
      </form>
    </AuthFrame>
  )
}

export function TwoStep() {
  const { session, send, finish, authPath, application } = useSession()
  const challenge = session.challenge
  const action = useAction()
  if (challenge?.step !== 'two-factor') return <Navigate replace to={authPath('/sign-in')} />
  return (
    <AuthFrame centered>
      <VerificationForm
        intro={(recovery) => (
          <Intro
            icon={recovery ? KeyRound : Fingerprint}
            application={application}
            title={recovery ? 'Use a recovery code' : 'Two-step verification'}
          >
            {recovery
              ? 'Enter one of your unused recovery codes.'
              : 'Enter the 6-digit code from your authenticator app.'}
          </Intro>
        )}
        label="Verify and sign in"
        action={action}
        demo={session.demo ? challenge : undefined}
        onVerify={async (data) => finish(await send('/auth/two-factor', data))}
      />
    </AuthFrame>
  )
}
