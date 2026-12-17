import { type ReactNode, useState } from 'react'
import { z } from 'zod'
import { KeyRound, Smartphone } from 'lucide-react'
import type { Action } from '@/lib/use-action'
import type { Verification } from '@/lib/contracts'
import { recoveryCode, verificationCode } from '@/lib/validation'
import { CodeField, Field, Submit } from './fields'

export function DemoFill({ code, onFill }: { code?: string; onFill: (code: string) => void }) {
  if (!code) return null
  return (
    <div className="mt-4 flex justify-center">
      <button
        className="inline-link text-[13px] text-muted-foreground"
        type="button"
        onClick={() => onFill(code)}
      >
        Use demo code <span className="font-medium tracking-[.4px] text-foreground">{code}</span>
      </button>
    </div>
  )
}

type VerificationFormProps = {
  action: Action
  onVerify: (input: Verification) => Promise<void>
  demo?: { demoCode?: string; demoRecoveryCode?: string }
  intro?: (recovery: boolean) => ReactNode
  label: string
  destructive?: boolean
}

export function VerificationForm({
  action,
  onVerify,
  demo,
  label,
  destructive,
  intro,
}: VerificationFormProps) {
  const [recovery, setRecovery] = useState(false)
  const [value, setValue] = useState('')
  const hint = recovery ? demo?.demoRecoveryCode : demo?.demoCode
  return (
    <form
      noValidate
      onSubmit={action.submit(
        z.object({ code: recovery ? recoveryCode : verificationCode }),
        async ({ code }) => onVerify({ method: recovery ? 'recovery' : 'authenticator', code }),
      )}
    >
      {intro?.(recovery)}
      {recovery ? (
        <Field
          name="code"
          label="Recovery code"
          placeholder="XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          action={action}
        />
      ) : (
        <CodeField action={action} value={value} onChange={setValue} />
      )}
      <Submit action={action} destructive={destructive}>
        {label}
      </Submit>
      <div className="mt-5 max-[481px]:mt-[22px] flex justify-center text-[13.5px] font-medium tracking-[-.12px]">
        <button
          type="button"
          className="inline-link inline-flex items-center gap-2"
          disabled={action.pending}
          onClick={() => {
            action.clear()
            setValue('')
            setRecovery(!recovery)
          }}
        >
          {recovery ? <Smartphone size={16} /> : <KeyRound size={16} />}
          {recovery ? 'Use an authenticator code' : 'Use a recovery code'}
        </button>
      </div>
      {hint && (
        <DemoFill
          code={hint}
          onFill={(code) => {
            action.clear()
            setValue(code)
          }}
        />
      )}
    </form>
  )
}
