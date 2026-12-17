import { useState } from 'react'
import { Mail, UserRoundPlus } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { EmailField, Field, Submit } from '@/components/fields'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { loginSchema, signUpSchema } from '@/lib/validation'
import { AuthFrame, BackLink, Intro } from './layout'

export function EmailSignIn() {
  const action = useAction()
  const { send, finish, authPath, session } = useSession()
  const { state } = useLocation()
  const [address, setAddress] = useState<string>(state?.demo ? (session.demo?.email ?? '') : '')
  return (
    <AuthFrame footer={<BackLink>Other sign-in options</BackLink>}>
      <form
        noValidate
        onSubmit={action.submit(loginSchema, async (data) =>
          finish(await send('/auth/login', data)),
        )}
      >
        <Intro icon={Mail} title="Sign in with email" />
        <EmailField
          action={action}
          defaultValue={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <Field
          name="password"
          label="Password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          action={action}
          defaultValue={state?.demo ? session.demo?.password : undefined}
          aside={
            <Link
              to={authPath('/forgot-password')}
              state={{ address }}
              className="inline-link text-[13px] font-normal text-muted-foreground"
            >
              Forgot password?
            </Link>
          }
        />
        <Submit action={action}>Sign in</Submit>
      </form>
    </AuthFrame>
  )
}

export function SignUp() {
  const { send, finish, authPath, session } = useSession()
  const action = useAction()
  const pending = session.challenge?.step === 'email' ? session.challenge : null
  return (
    <AuthFrame
      footer={
        <>
          Already have an account?{' '}
          <Link className="inline-link font-medium text-foreground" to={authPath('/sign-in')}>
            Sign in
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={action.submit(signUpSchema, async (data) =>
          finish(await send('/auth/register', data)),
        )}
      >
        <Intro icon={UserRoundPlus} title="Create your account">
          One account for every <b>@chetqn</b> app.
        </Intro>
        <Field
          name="name"
          label="Full name"
          autoComplete="name"
          placeholder="Your name"
          maxLength={80}
          defaultValue={pending?.name}
          action={action}
        />
        <EmailField action={action} defaultValue={pending?.email} />
        <Field
          name="password"
          label="Password"
          type="password"
          placeholder="At least 12 characters"
          autoComplete="new-password"
          action={action}
        />
        <Submit action={action}>Create account</Submit>
      </form>
    </AuthFrame>
  )
}
