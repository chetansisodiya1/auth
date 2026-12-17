import { ViewTransition, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, type LucideIcon } from 'lucide-react'
import { BrandTile, ConnectedMarks } from '@/components/identity'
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
      <ViewTransition name="auth-card" enter="none" exit="none" update="none">
        <div className={cn('auth-card', entry && 'entry', (entry || centered) && 'text-center')}>
          {children}
          {footer && <div className="auth-footer">{footer}</div>}
        </div>
      </ViewTransition>
    </main>
  )
}

export function Intro({
  title,
  children,
  icon,
  application,
}: {
  title: string
  children?: ReactNode
  icon?: LucideIcon
  application?: ReturnType<typeof useSession>['application']
}) {
  return (
    <div className="intro">
      {application ? (
        <ConnectedMarks application={application} />
      ) : (
        icon && <BrandTile icon={icon} />
      )}
      <h1>{title}</h1>
      {application && (
        <p>
          Continue to <b>{application.name}</b>
        </p>
      )}
      {children && <p>{children}</p>}
    </div>
  )
}
