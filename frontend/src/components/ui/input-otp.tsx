import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp'
import type { ComponentProps } from 'react'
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
      containerClassName={cn('flex w-full gap-[9px] max-[480px]:gap-[7px]', className)}
      {...props}
      render={({ slots }) => (
        <>
          {slots.map((slot, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={cn(
                'grid h-[58px] min-w-0 flex-1 place-items-center rounded-[10px] border border-input bg-field text-2xl font-medium tracking-normal transition-[box-shadow,border-color] max-[480px]:h-[55px] max-[480px]:text-[22px]',
                props['aria-invalid'] && 'border-destructive',
                slot.isActive && 'border-foreground shadow-focus',
              )}
            >
              {slot.char}
              {slot.hasFakeCaret && <span className="caret h-6 w-[1.5px] bg-foreground" />}
            </span>
          ))}
        </>
      )}
    />
  )
}
