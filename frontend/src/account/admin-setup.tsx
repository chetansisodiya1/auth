import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Copy, Fingerprint, ShieldCheck } from 'lucide-react'
import { z } from 'zod'
import type { Account } from '@/lib/contracts'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import { verificationCode } from '@/lib/validation'
import { CodeField, Field, Submit } from '@/components/fields'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Row, Section } from './rows'

export function AccountId({ id, compact }: { id: string; compact?: boolean }) {
  const { notify } = useSession()
  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      notify('Account ID copied.')
    } catch {
      notify('Select the account ID to copy it manually.')
    }
  }
  return (
    <div className="account-id">
      <Fingerprint size={17} strokeWidth={1.7} />
      <span>Account ID</span>
      <code className={compact ? 'desktop-label' : undefined}>{id}</code>
      {compact && (
        <code className="mobile-label" title={id}>
          {id.length > 8 ? id.slice(0, 3) + '…' + id.slice(-4) : id}
        </code>
      )}
      <Button type="button" size="icon" variant="ghost" aria-label="Copy account ID" onClick={copy}>
        <Copy size={14} />
      </Button>
    </div>
  )
}

export function AccountIdentity({ user }: { user: Account }) {
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const { notify, send, update } = useSession()
  const action = useAction()
  const navigate = useNavigate()
  if (!user.id) return null
  return (
    <>
      {user.adminSetup && user.twoFactor && (
        <Section title="First admin setup">
          <Row
            icon={ShieldCheck}
            title="Activate admin access"
            action={{ label: 'Activate admin access', onClick: () => setShow(true) }}
          >
            This account was selected on the server. Verify your setup key and authenticator.
          </Row>
        </Section>
      )}
      <AccountId id={user.id} />
      {show && (
        <Dialog
          title="Activate admin access"
          description="Continue only if you ran the admin setup command. Confirm with a fresh code from your authenticator."
          locked={action.pending}
          onClose={() => {
            setShow(false)
            setCode('')
            action.clear()
          }}
        >
          <form
            noValidate
            onSubmit={action.submit(
              z.object({
                key: z
                  .string()
                  .trim()
                  .regex(/^[0-9a-f]{64}$/, 'Enter the 64-character key from your terminal.'),
                code: verificationCode,
              }),
              async (data) => {
                update(await send('/account/admin/claim', data))
                notify('Admin access activated.')
                navigate('/admin', { replace: true })
              },
            )}
          >
            <Field
              name="key"
              label="One-time setup key"
              action={action}
              type="password"
              autoComplete="off"
              spellCheck={false}
            />
            <CodeField action={action} value={code} onChange={setCode} />
            <Submit action={action}>Verify and activate</Submit>
          </form>
        </Dialog>
      )}
    </>
  )
}
