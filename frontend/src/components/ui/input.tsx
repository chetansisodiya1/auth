import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'h-[45px] w-full min-w-0 rounded-[10px] border border-input bg-field px-[14px] text-[14.5px] tracking-[-.08px] text-foreground placeholder:text-placeholder outline-none transition-[color,border-color,box-shadow] focus:border-foreground focus:shadow-focus aria-invalid:border-destructive disabled:opacity-60',
        className,
      )}
      {...props}
    />
  )
}
