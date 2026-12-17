import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Copy, ShieldCheck } from 'lucide-react'
import { z } from 'zod'
import type { Account } from '@/lib/contracts'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import { verificationCode } from '@/lib/validation'
import { CodeField, Field, Submit } from '@/components/fields'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Row, Section } from './rows'

export function AccountIdentity({ user }: { user: Account }) {
  const [show, setShow] = useState(false)
  const [code, setCode] = useState('')
  const { notify, send, update } = useSession()
  const action = useAction()
  const navigate = useNavigate()
  if (!user.id) return null
  const id = user.id
  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      notify('Account ID copied.')
    } catch {
      notify('Select the account ID to copy it manually.')
    }
  }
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
      <div className="mt-7 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Account ID</p>
          <code className="mt-1 block text-xs break-all text-muted-foreground select-all">
            {id}
          </code>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Copy account ID"
          onClick={copy}
        >
          <Copy size={16} />
        </Button>
      </div>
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
