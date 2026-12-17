import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { Monogram } from '@/components/marks'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'

export function BackLink({
  to = '/sign-in',
  children = 'Back to sign in',
}: {
  to?: string
  children?: ReactNode
}) {
  const { authPath } = useSession()
  return (
    <Link className="inline-link inline-flex items-center gap-[7px]" to={authPath(to)}>
      <ArrowLeft size={15} />
      {children}
    </Link>
  )
}

export function SignUpLink() {
  const { authPath } = useSession()
  return (
    <>
      New here?{' '}
      <Link to={authPath('/sign-up')} className="inline-link font-medium text-foreground">
        Create an account
      </Link>
    </>
  )
}

type FrameProps = {
  children: ReactNode
  footer?: ReactNode
  entry?: boolean
  centered?: boolean
}

export function AuthFrame({ children, footer = <BackLink />, entry, centered }: FrameProps) {
  return (
    <main className="auth-layout">
      <div className="w-full max-w-[416px]">
        {!entry && (
          <div className="mb-[25px] flex justify-center max-[480px]:mb-[22px]">
            <Monogram />
          </div>
        )}
        <div className={cn('panel', entry && 'entry', (entry || centered) && 'text-center')}>
          {children}
        </div>
        {footer && <div className="sub">{footer}</div>}
      </div>
    </main>
  )
}

export function Intro({
  title,
  children,
  icon: Icon,
  centered,
}: {
  title: string
  children?: ReactNode
  icon?: LucideIcon
  centered?: boolean
}) {
  return (
    <div className={cn('intro', centered && 'verify')}>
      {Icon && (
        <div
          className={cn(
            'mb-[22px] grid size-11 place-items-center rounded-[13px] border border-input bg-secondary shadow-[inset_0_1px_var(--edge)]',
            centered && 'mx-auto mb-[21px]',
          )}
        >
          <Icon size={22} />
        </div>
      )}
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  )
}
