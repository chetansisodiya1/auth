import { useState } from 'react'
import { Copy, Download, Check } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { CodeField, FormError, Submit } from '@/components/fields'
import { VerificationForm } from '@/components/verification'
import type { Setup } from '@/lib/contracts'
import { useSession } from '@/lib/session'
import { useAction } from '@/lib/use-action'
import { verificationCode } from '@/lib/validation'

type Props = { mode: 'setup' | 'disable' | 'regenerate'; onClose: () => void }

function RecoveryCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const content = codes.join('\n')
  async function copy() {
    try {
      await navigator.clipboard.writeText(content)
      setError('')
      setCopied(true)
    } catch {
      setError('Copy the codes manually or download them instead.')
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([content + '\n'], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'chetqn-recovery-codes.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Dialog
      title="Save your recovery codes"
      description="Keep these codes somewhere safe. Each works once, and you won’t see this list again."
      onClose={onClose}
    >
      <div className="mt-5 grid grid-cols-2 gap-x-2 gap-y-3.5 rounded-xl border bg-[var(--subtle)] px-2 py-4 text-center font-mono text-[12.5px] tracking-normal max-[370px]:text-[11px]">
        {codes.map((code) => (
          <span key={code}>{code}</span>
        ))}
      </div>
      <FormError message={error} />
      <div className="mt-4 grid grid-cols-2 gap-2 max-[350px]:[&_button]:px-1 max-[350px]:[&_button]:text-xs">
        <Button size="sm" variant="outline" onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy codes'}
        </Button>
        <Button size="sm" variant="outline" onClick={download}>
          <Download size={14} />
          Download
        </Button>
      </div>
      <Button className="mt-5 w-full" onClick={onClose}>
        I’ve saved my codes
      </Button>
    </Dialog>
  )
}

export function AuthenticatorDialog({ mode, onClose }: Props) {
  const [setup, setSetup] = useState<Setup>()
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[]>()
  const action = useAction()
  const { send, update, notify, session } = useSession()
  if (codes) return <RecoveryCodes codes={codes} onClose={onClose} />
  if (mode === 'setup')
    return (
      <Dialog
        title="Set up an authenticator"
        description={
          setup
            ? 'Scan this QR code in your authenticator app or enter the setup key. Then enter the 6-digit code.'
            : 'Use an authenticator app to generate a new sign-in code every 30 seconds.'
        }
        onClose={onClose}
        locked={action.pending}
      >
        {setup ? (
          <form
            noValidate
            onSubmit={action.submit(z.object({ code: verificationCode }), async (data) => {
              const result = await send('/account/two-factor/enable', data)
              update(result.session)
              setCodes(result.codes)
            })}
          >
            <QRCodeSVG
              className="mx-auto mt-5 rounded-[14px] border border-[#e6e6ea]"
              size={168}
              value={setup.uri}
              marginSize={4}
              title="Authenticator setup QR code"
            />
            <div className="mt-3 rounded-lg border bg-field p-2 text-center font-mono text-[13px] tracking-normal break-all select-all">
              {setup.secret}
            </div>
            <CodeField action={action} value={code} onChange={setCode} />
            <Submit action={action}>Enable two-step verification</Submit>
          </form>
        ) : (
          <>
            <FormError message={action.error} />
            <Button
              className="mt-6 w-full"
              busy={action.pending}
              onClick={() =>
                action.run(async () => setSetup(await send('/account/two-factor/setup', {})))
              }
            >
              Show QR code
            </Button>
          </>
        )}
      </Dialog>
    )
  const disable = mode === 'disable'
  return (
    <Dialog
      title={disable ? 'Manage authenticator' : 'Regenerate recovery codes?'}
      description={
        <>
          {disable
            ? 'Two-step verification is on. To turn it off and delete your recovery codes, enter an authenticator or recovery code.'
            : 'This replaces all previous recovery codes. Enter an authenticator or recovery code to continue.'}
          {session.demo?.authenticatorCode && (
            <>
              {' '}
              Demo code <strong>{session.demo.authenticatorCode}</strong>.
            </>
          )}
        </>
      }
      onClose={onClose}
      locked={action.pending}
    >
      <VerificationForm
        action={action}
        label={disable ? 'Turn off two-step verification' : 'Generate new codes'}
        destructive={disable}
        onVerify={async (data) => {
          if (disable) {
            update(await send('/account/two-factor/disable', data))
            notify('Two-step verification is off.')
            onClose()
          } else {
            const result = await send('/account/recovery-codes', data)
            update(result.session)
            setCodes(result.codes)
          }
        }}
      />
    </Dialog>
  )
}
