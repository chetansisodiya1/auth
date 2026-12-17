import { useState } from 'react'
import { KeyRound, LockKeyhole, MailCheck } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { z } from 'zod'
import { EmailField, PasswordPair, Submit } from '@/components/fields'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import { email, resetSchema } from '@/lib/validation'
import { AuthFrame, Intro } from './layout'

export function ForgotPassword() {
  const { send, session, isNotes } = useSession()
  const { state } = useLocation()
  const action = useAction()
  const [result, setResult] = useState<{ address: string; token?: string }>()
  const params = new URLSearchParams()
  if (result?.token) params.set('token', result.token)
  if (isNotes) params.set('app', 'notes')
  return (
    <AuthFrame centered={Boolean(result)}>
      {result ? (
        <>
          <Intro title="Check your email" icon={MailCheck}>
            If an account exists for <b>{result.address}</b>, you’ll get a link to reset your
            password.
          </Intro>
          {session.demo &&
            (result.token ? (
              <Button className="mt-6 w-full" asChild>
                <Link to={'/reset-password?' + params.toString()}>Open demo reset link</Link>
              </Button>
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">
                No demo account matches this address. Try {session.demo.email}.
              </p>
            ))}
          <Button
            type="button"
            variant="outline"
            className="mt-6 w-full"
            onClick={() => setResult(undefined)}
          >
            Try another email
          </Button>
        </>
      ) : (
        <form
          noValidate
          onSubmit={action.submit(z.object({ email }), async (data) => {
            const response = await send('/auth/forgot-password', data)
            setResult({ address: data.email, token: response.demoResetToken })
          })}
        >
          <Intro title="Forgot password?" icon={KeyRound}>
            Enter your email to get a password reset link.
          </Intro>
          <EmailField action={action} defaultValue={state?.address} />
          <Submit action={action}>Send reset link</Submit>
        </form>
      )}
    </AuthFrame>
  )
}

export function ResetPassword() {
  const [params] = useSearchParams()
  const { send, authPath, finish } = useSession()
  const action = useAction()
  const token = params.get('token')
  return (
    <AuthFrame>
      {!token ? (
        <>
          <Intro icon={LockKeyhole} title="Reset link missing">
            Request a new link to reset your password.
          </Intro>
          <Button className="mt-6 w-full" asChild>
            <Link to={authPath('/forgot-password')}>Request a reset link</Link>
          </Button>
        </>
      ) : (
        <form
          noValidate
          onSubmit={action.submit(resetSchema, async ({ password }) => {
            const next = await send('/auth/reset-password', { token, password })
            finish(next, 'Password reset. Sign in with your new password.')
          })}
        >
          <Intro icon={LockKeyhole} title="Set a new password">
            Use at least 12 characters.
          </Intro>
          <PasswordPair action={action} />
          <Submit action={action}>Reset password</Submit>
          {action.error && (
            <Link
              className="inline-link mt-4 block text-center text-sm"
              to={authPath('/forgot-password')}
            >
              Request a new link
            </Link>
          )}
        </form>
      )}
    </AuthFrame>
  )
}
