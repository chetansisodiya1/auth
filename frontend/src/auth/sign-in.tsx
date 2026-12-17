import { useState } from 'react'
import { AppWindow, Link2 } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { EmailIcon, GitHubIcon, GoogleIcon, Monogram, NotesIcon } from '@/components/marks'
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
  const AppIcon = application?.icon === 'link' ? Link2 : AppWindow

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
      {application ? (
        <div className="mt-[3px] mb-[22px] flex items-center justify-center gap-[14px]">
          <Monogram size={41} />
          <span className="bridge-dots" />
          {application.logo ? (
            <img src={application.logo} alt="" className="size-10 rounded-[11px] border" />
          ) : application.icon === 'notes' ? (
            <NotesIcon />
          ) : (
            <span className="grid size-10 place-items-center rounded-[11px] bg-foreground text-background">
              <AppIcon aria-hidden="true" size={22} />
            </span>
          )}
        </div>
      ) : (
        <div className="mt-px mb-[17px] flex justify-center max-[480px]:mb-[15px]">
          <Monogram size={48} />
        </div>
      )}
      <Intro title={application ? 'Continue to ' + application.name : 'Sign in'}>
        A single sign-in for <b>@chetqn</b> apps.
      </Intro>
      <div className="mt-[27px] grid gap-[11px] max-[481px]:[&>[data-slot=button]]:h-12">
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
            <EmailIcon />
            Continue with email
          </Link>
        </Button>
      </div>
      <FormError message={action.error || providerError} />
    </AuthFrame>
  )
}
