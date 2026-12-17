import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp'
import { Fragment, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function InputOTP({
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'children'> & {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <OTPInput
      id="code"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      pattern={REGEXP_ONLY_DIGITS}
      pushPasswordManagerStrategy="none"
      pasteTransformer={(text) => text.replace(/[\s-]/g, '')}
      containerClassName={cn('otp-group', className)}
      {...props}
      render={({ slots }) => (
        <>
          {slots.map((slot, index) => (
            <Fragment key={index}>
              {index === 3 && <span className="otp-divider" aria-hidden="true" />}
              <span
                aria-hidden="true"
                className={cn(
                  'otp-digit',
                  slot.char && 'bg-secondary',
                  props['aria-invalid'] && 'border-destructive',
                  slot.isActive && 'border-foreground shadow-focus',
                )}
              >
                {slot.char}
                {slot.hasFakeCaret && <span className="caret h-[1.05em] w-[1.5px] bg-foreground" />}
              </span>
            </Fragment>
          ))}
        </>
      )}
    />
  )
}
