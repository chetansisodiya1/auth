import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Check,
  Copy,
  LoaderCircle,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { CodeField, Submit } from '@/components/fields'
import { ApiError, readAdmin } from '@/lib/api'
import { verificationCode } from '@/lib/validation'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import type { Page } from './types'

type Result<T> = { path: string; version: number } & ({ data: T } | { error: string })

export function Resource<T>({
  path,
  children,
}: {
  path: string
  children: (data: T, reload: () => void) => ReactNode
}) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Result<T>>()
  const { refresh } = useSession()
  function retry() {
    setVersion((n) => n + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    readAdmin<T>(path, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data, path, version })
      })
      .catch(async (cause) => {
        if (controller.signal.aborted) return
        if (cause instanceof ApiError && [401, 403].includes(cause.status)) await refresh()
        if (!controller.signal.aborted)
          setResult({
            path,
            version,
            error: cause instanceof ApiError ? cause.message : 'Couldn’t load these details.',
          })
      })
    return () => controller.abort()
  }, [path, version, refresh])
  if (!result || result.path !== path || result.version !== version)
    return (
      <div className="ad-pending" role="status">
        <LoaderCircle className="animate-spin" size={19} /> Loading…
      </div>
    )
  if ('error' in result)
    return (
      <div className="ad-empty" role="alert">
        <p>{result.error}</p>
        <Button size="sm" variant="outline" onClick={retry}>
          <RefreshCw size={14} />
          Try again
        </Button>
      </div>
    )
  return children(result.data, retry)
}

export function PageTitle({
  title,
  description,
  children,
  back,
  mark,
}: {
  title: string
  description?: ReactNode
  mark?: ReactNode
  children?: ReactNode
  back?: { path: string; label: string }
}) {
  return (
    <>
      {back && (
        <Link to={back.path} className="ad-back">
          <ArrowLeft size={14} />
          {back.label}
        </Link>
      )}
      <div className={mark ? 'ad-page-title ad-detail-title' : 'ad-page-title'}>
        {mark}
        <div>
          <div className="ad-heading">
            <h1>{title}</h1>
            {mark && children}
          </div>
          {description && <p>{description}</p>}
        </div>
        {!mark && children}
      </div>
    </>
  )
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="ad-empty">
      <span className="ad-symbol">
        <Icon size={21} />
      </span>
      <strong>{title}</strong>
      {children}
    </div>
  )
}

export function Pager({ page, onPage }: { page: Page<unknown>; onPage: (value: number) => void }) {
  if (!page.total && page.page === 1) return null
  const first = (page.page - 1) * page.pageSize
  return (
    <div className="ad-pager">
      <span>
        {page.items.length ? first + 1 + '–' + (first + page.items.length) : '0'} of{' '}
        {page.total.toLocaleString()}
      </span>
      <div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous page"
          onClick={() => onPage(page.page - 1)}
          disabled={page.page === 1}
        >
          <ChevronLeft size={16} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next page"
          onClick={() => onPage(page.page + 1)}
          disabled={first + page.pageSize >= page.total}
        >
          <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  )
}

export function CopyValue({
  label,
  value,
  sensitive = false,
}: {
  label: string
  value: string
  sensitive?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const { notify } = useSession()
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      notify('Select the value to copy it manually.')
    }
  }
  return (
    <div className="ad-value">
      <span>{label}</span>
      <div>
        <code className={sensitive ? 'ad-secret' : ''}>{value}</code>
        <Button
          size="icon"
          variant="ghost"
          type="button"
          onClick={copy}
          aria-label={'Copy ' + label.toLowerCase()}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </Button>
      </div>
      <span role="status" className="sr-only">
        {copied ? label + ' copied' : ''}
      </span>
    </div>
  )
}

export function ProofForm({
  label,
  danger = false,
  onConfirm,
}: {
  label: string
  danger?: boolean
  onConfirm: (code: string) => Promise<void>
}) {
  const action = useAction()
  const [value, setValue] = useState('')
  const schema = z.object({
    code: verificationCode,
  })
  return (
    <form
      noValidate
      onSubmit={action.submit(schema, async ({ code }) => {
        try {
          await onConfirm(code)
        } finally {
          setValue('')
        }
      })}
    >
      <p className="mt-5 text-sm font-medium">Authenticator code</p>
      <p className="mt-1 text-[13px] text-muted-foreground">
        Use a fresh six-digit code. If you just used one, wait for it to change.
      </p>
      <div className="[&>div]:mt-3">
        <CodeField action={action} value={value} onChange={setValue} />
      </div>
      <Submit action={action} destructive={danger}>
        {label}
      </Submit>
    </form>
  )
}

export function ConfirmAction({
  title,
  description,
  label,
  danger,
  onCancel,
  onConfirm,
}: {
  title: string
  description: ReactNode
  label: string
  danger?: boolean
  onCancel: () => void
  onConfirm: (code: string) => Promise<void>
}) {
  const [locked, setLocked] = useState(false)
  return (
    <Dialog title={title} description={description} locked={locked} onClose={onCancel}>
      <ProofForm
        label={label}
        danger={danger}
        onConfirm={async (code) => {
          setLocked(true)
          try {
            await onConfirm(code)
          } finally {
            setLocked(false)
          }
        }}
      />
      <Button
        className="mt-2 w-full"
        size="sm"
        variant="ghost"
        disabled={locked}
        onClick={onCancel}
      >
        Cancel
      </Button>
    </Dialog>
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'good' | 'bad'
}) {
  return <span className={'ad-badge ' + tone}>{children}</span>
}

export function When({ value, compact }: { value: number | string | null; compact?: boolean }) {
  if (!value) return <>Unavailable</>
  const date = new Date(value)
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {(!compact || date.toDateString() !== new Date().toDateString()) &&
        date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) +
          ' · '}
      {date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
    </time>
  )
}
