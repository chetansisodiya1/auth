import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { initials } from './format'

export function Avatar({ name, avatar }: { name: string; avatar: string | null }) {
  return (
    <div className="avatar" aria-hidden="true">
      {avatar ? <img alt="" className="size-full object-cover" src={avatar} /> : initials(name)}
    </div>
  )
}

export function Section({
  title,
  children,
  id,
  aside,
}: {
  title: string
  children: ReactNode
  id?: string
  aside?: ReactNode
}) {
  return (
    <section className="section" id={id} tabIndex={id ? -1 : undefined} aria-label={title}>
      <div className="section-heading">
        <h2>{title}</h2>
        {aside}
      </div>
      <div className="panel settings">{children}</div>
    </section>
  )
}

type RowProps = {
  title: ReactNode
  icon: LucideIcon | (() => ReactNode)
  children: ReactNode
  status?: string
  detail?: ReactNode
  to?: string
  action?: { label: string; onClick: () => void; danger?: boolean; disabled?: boolean }
}

export function Row({ title, icon: Icon, children, action, to, status, detail }: RowProps) {
  const content = (
    <>
      <div className={cn('setting-icon', action?.danger && 'text-destructive')}>
        <Icon size={18} strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
      {detail}
      {status && <span className={cn('status', status === 'Off' && 'offline')}>{status}</span>}
      {action && (
        <Button
          type="button"
          className={cn('mini row-action', action.danger && 'text-destructive')}
          variant="outline"
          size="sm"
          onClick={action.onClick}
          disabled={action.disabled}
          aria-label={action.label}
        >
          <span className="desktop-label">{action.label}</span>
          <ChevronRight size={16} className="mobile-label" />
        </Button>
      )}
      {to && <ChevronRight size={17} className="text-muted-foreground" />}
    </>
  )
  return to ? (
    <Link to={to} className="setting hover:[&_h3]:underline">
      {content}
    </Link>
  ) : (
    <div className="setting">{content}</div>
  )
}
