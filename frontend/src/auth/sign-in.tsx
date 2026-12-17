import { useState } from 'react'
import { Mail } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { GitHubIcon, GoogleIcon } from '@/components/marks'
import { BrandTile, ConnectedMarks } from '@/components/identity'
import { FormError } from '@/components/fields'
import type { Provider } from '@/lib/contracts'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { AuthFrame, Intro, SignUpLink } from './layout'

export function SignIn() {
  const { session, application, authPath, send, finish } = useSession()
  const [provider, setProvider] = useState<Provider>()
  const action = useAction()
  const { search } = useLocation()
  const error = new URLSearchParams(search).get('error')
  const providerError =
    error === 'unavailable'
      ? 'This provider is not configured yet. You can sign in with email.'
      : error === 'existing'
        ? 'This email already has an account. Sign in with your original method, then link the new one under Security → Connected accounts.'
        : error
          ? 'Sign-in was cancelled or failed. Please try again.'
          : ''

  function start(next: Provider) {
    setProvider(next)
    if (!session.demo) {
      window.location.assign(authPath('/oauth2/authorization/' + next))
      return
    }
    void action.run(async () => finish(await send('/demo/provider', { provider: next })))
  }
  return (
    <AuthFrame entry footer={<SignUpLink />}>
      {application ? <ConnectedMarks application={application} /> : <BrandTile />}
      <Intro title={application ? 'Continue to ' + application.name : 'Sign in'}>
        A single sign-in for <b>@chetqn</b> apps.
      </Intro>
      <div className="providers">
        <Button
          variant="outline"
          onClick={() => start('google')}
          disabled={action.pending}
          busy={provider === 'google' && action.pending}
        >
          {!(action.pending && provider === 'google') && <GoogleIcon />}Continue with Google
        </Button>
        <Button
          variant="outline"
          onClick={() => start('github')}
          disabled={action.pending}
          busy={provider === 'github' && action.pending}
        >
          {!(action.pending && provider === 'github') && <GitHubIcon />}Continue with GitHub
        </Button>
        <Button variant="outline" asChild>
          <Link to={authPath('/sign-in/email')}>
            <Mail size={20} strokeWidth={1.85} />
            Continue with email
          </Link>
        </Button>
      </div>
      <FormError message={action.error || providerError} />
    </AuthFrame>
  )
}
