import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { FormError } from '@/components/fields'
import { GitHubIcon, GoogleIcon } from '@/components/marks'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { ApiError } from '@/lib/api'
import type { Account, Provider } from '@/lib/contracts'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { Row, Section } from './rows'

const providers = {
  google: { name: 'Google', icon: GoogleIcon, origin: 'https://accounts.google.com' },
  github: { name: 'GitHub', icon: GitHubIcon, origin: 'https://github.com' },
}

function linkMessage(result: string | null) {
  switch (result) {
    case 'mismatch':
      return 'Choose an account whose verified primary email matches your Chetqn email.'
    case 'conflict':
      return 'This sign-in method is already linked. Choose a different account.'
    case 'expired':
      return 'Sign out and sign back in before linking a new sign-in method.'
    case 'failed':
      return 'Linking was cancelled or could not be verified. Please try again.'
    case 'review':
      return 'This request has expired. Start linking again.'
    default:
      return ''
  }
}

export function ConnectedAccounts({ user }: { user: Account }) {
  const { send, update, notify, refresh } = useSession()
  const action = useAction()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const result = params.get('link')
  // A background session refresh must never swap the identity being reviewed in this tab.
  const [reviewToken] = useState(user.pendingLink?.token)
  const review =
    result === 'review' && reviewToken === user.pendingLink?.token ? user.pendingLink : undefined
  if (!user.providers?.length) return null

  function start(provider: Provider) {
    void action.run(async () => {
      const { authorizationUrl } = await send('/account/providers/start', { provider })
      const url = new URL(authorizationUrl)
      if (url.origin !== providers[provider].origin || url.username || url.password) {
        throw new Error('Unexpected provider')
      }
      window.location.assign(url.href)
    })
  }

  function decide(confirm: boolean) {
    if (!review) return
    void action.run(async () => {
      try {
        update(await send('/account/providers/finish', { token: review.token, confirm }))
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) await refresh()
        throw cause
      }
      navigate('/security', { replace: true })
      if (confirm) notify(providers[review.provider].name + ' linked. You can now sign in with it.')
    })
  }

  return (
    <>
      <Section title="Connected accounts" id="connections">
        {user.providers.map(({ id, linked }) => {
          const { name, icon } = providers[id]
          return (
            <Row
              key={id}
              icon={icon}
              title={name}
              status={linked ? 'Linked' : undefined}
              action={
                linked
                  ? undefined
                  : {
                      label: 'Link ' + name,
                      onClick: () => start(id),
                      disabled: action.pending,
                    }
              }
            >
              {linked ? user.email : 'Use the same verified email to sign in.'}
            </Row>
          )
        })}
      </Section>
      {review ? (
        <Dialog
          title={'Link ' + providers[review.provider].name + '?'}
          description={
            <>
              You’ll be able to use {providers[review.provider].name} to sign in as{' '}
              <strong className="break-all">{user.email}</strong>. Your other Chetqn sessions will
              end.
            </>
          }
          locked={action.pending}
          onClose={() => decide(false)}
        >
          <FormError message={action.error} />
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={action.pending}
              onClick={() => decide(false)}
            >
              Cancel
            </Button>
            <Button size="sm" busy={action.pending} onClick={() => decide(true)}>
              Confirm link
            </Button>
          </div>
        </Dialog>
      ) : (
        <FormError message={action.error || linkMessage(result)} />
      )}
    </>
  )
}
