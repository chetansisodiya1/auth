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
          'bg-primary text-primary-foreground border border-primary bg-[linear-gradient(#fff1,transparent)] shadow-[inset_0_1px_1px_#ffffff24,0_1px_2px_#0002,0_3px_6px_-4px_#0002] hover:bg-primary/90',
        outline:
          'bg-secondary border border-[var(--rim)] shadow-[var(--surface-shadow)] hover:bg-accent hover:border-hover',
        ghost: 'text-muted-foreground hover:text-foreground hover:bg-accent',
        destructive: 'bg-[#bc3432] border border-[#bc3432] text-white hover:bg-[#a82f2d]',
      },
      size: {
        default:
          'h-[49px] rounded-[13px] gap-[10px] px-[15px] text-[14px] font-semibold leading-tight tracking-[-.015em]',
        sm: 'h-9 rounded-[10px] gap-2 px-[14px] text-[13px] tracking-[-.015em]',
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
