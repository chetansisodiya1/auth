import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'

const variants = cva(
  'relative inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-[background-color,border-color,box-shadow,transform,opacity,color] duration-150 disabled:pointer-events-none disabled:opacity-60 active:scale-[.985] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground border border-primary shadow-[0_1px_2px_#0000000a] hover:bg-primary/90',
        outline:
          'bg-secondary border border-input shadow-[inset_0_1px_var(--edge),0_1.5px_2px_#0000000a] hover:bg-accent hover:border-hover',
        ghost: 'text-muted-foreground hover:text-foreground hover:bg-accent',
        destructive: 'bg-[#bc3432] border border-[#bc3432] text-white hover:bg-[#a82f2d]',
      },
      size: {
        default:
          'h-[46px] rounded-[11px] gap-[10px] px-[15px] text-[15px] leading-none tracking-[-.19px]',
        sm: 'h-[34px] rounded-[9px] gap-[7px] px-[13px] text-[13.5px] tracking-[-.14px]',
        icon: 'size-9 rounded-[9px]',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof variants> & {
    asChild?: boolean
    busy?: boolean
  }

export function Button({
  className,
  variant,
  size,
  asChild,
  busy,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot.Root : 'button'
  return (
    <Component
      data-slot="button"
      className={cn(variants({ variant, size }), className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? (
        <>
          <LoaderCircle aria-hidden size={17} className="animate-spin" />
          {children}
        </>
      ) : (
        children
      )}
    </Component>
  )
}
