import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { Input } from './ui/input'
import { InputOTP } from './ui/input-otp'
import { Button } from './ui/button'
import type { Action } from '@/lib/use-action'

type FieldProps = ComponentProps<'input'> & {
  name: string
  label: string
  action: Action
  aside?: ReactNode
}

export function Field({ action, aside, label, name, type = 'text', ...props }: FieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  const error = action.errors[name]
  return (
    <div className="field text-left">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-[13px] font-medium tracking-[-.15px]">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <Input
          id={id}
          name={name}
          required
          type={password && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? id + '-error' : undefined}
          className={password ? 'pr-[45px]' : undefined}
          onInput={() => action.clear(name)}
          {...props}
        />
        {password && (
          <button
            type="button"
            className="absolute inset-y-0 right-0 grid w-[45px] place-items-center text-muted-foreground hover:text-foreground"
            onClick={() => setVisible((v) => !v)}
            aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            aria-pressed={visible}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {error && (
        <div id={id + '-error'} className="field-error" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}

export function EmailField({
  action,
  defaultValue,
  onChange,
}: Pick<FieldProps, 'action' | 'defaultValue' | 'onChange'>) {
  return (
    <Field
      name="email"
      label="Email address"
      type="email"
      placeholder="you@example.com"
      autoComplete="email"
      autoCapitalize="none"
      spellCheck={false}
      defaultValue={defaultValue}
      onChange={onChange}
      action={action}
    />
  )
}

export function PasswordPair({ action }: { action: Action }) {
  return (
    <>
      <Field
        name="password"
        label="New password"
        type="password"
        placeholder="At least 12 characters"
        autoComplete="new-password"
        action={action}
      />
      <Field
        name="confirmPassword"
        label="Confirm password"
        type="password"
        placeholder="Re-enter new password"
        autoComplete="new-password"
        action={action}
      />
    </>
  )
}

export function CodeField({
  action,
  value,
  onChange,
}: {
  action: Action
  value: string
  onChange: (value: string) => void
}) {
  const error = action.errors.code
  return (
    <div className="code-field">
      <InputOTP
        aria-label="6-digit verification code"
        value={value}
        onChange={(code) => {
          action.clear('code')
          onChange(code)
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'code-error' : undefined}
      />
      {error && (
        <div id="code-error" className="field-error" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}

export function FormError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      {message}
    </p>
  ) : null
}

export function Submit({
  action,
  children,
  disabled = false,
  destructive = false,
}: {
  action: Action
  children: ReactNode
  disabled?: boolean
  destructive?: boolean
}) {
  return (
    <>
      <FormError message={action.error} />
      <Button
        type="submit"
        variant={destructive ? 'destructive' : 'default'}
        busy={action.pending}
        disabled={disabled}
        className="mt-6 w-full"
      >
        {children}
      </Button>
    </>
  )
}
