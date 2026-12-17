import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'h-[47px] w-full min-w-0 rounded-xl border border-input bg-field px-[14px] text-[14px] tracking-[-.014em] shadow-[0_1.5px_2px_var(--depth)] text-foreground placeholder:text-placeholder outline-none transition-[color,border-color,box-shadow] focus:border-foreground focus:shadow-focus aria-invalid:border-destructive disabled:opacity-60',
        className,
      )}
      {...props}
    />
  )
}
