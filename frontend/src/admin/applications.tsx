import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowUpRight,
  Blocks,
  ChevronRight,
  Pencil,
  Plus,
  RotateCw,
  ShieldCheck,
  ShieldOff,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { CodeField, Field, FormError } from '@/components/fields'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import { verificationCode } from '@/lib/validation'
import { makeAvatar } from '@/account/photo'
import { Badge, ConfirmAction, CopyValue, Empty, PageTitle, Pager, Resource, When } from './common'
import type { AppAction, AppForm, AppResult, Page, RegisteredApp } from './types'

function host(value: string) {
  try {
    return new URL(value).host
  } catch {
    return value
  }
}

function AppMark({ app, size = 42 }: { app: RegisteredApp; size?: number }) {
  return (
    <span className="ad-app-logo" style={{ width: size, height: size }}>
      {app.logo ? <img alt="" src={app.logo} /> : <Blocks size={Math.round(size * 0.4)} />}
    </span>
  )
}

export function ApplicationsPage() {
  const [page, setPage] = useState(1)
  return (
    <>
      <PageTitle
        title="Applications"
        description="Websites and services that use Chetqn Auth for sign-in."
      >
        <Button asChild size="sm">
          <Link to="/admin/applications/new">
            <Plus size={15} />
            Register application
          </Link>
        </Button>
      </PageTitle>
      <section className="ad-card">
        <Resource<Page<RegisteredApp>> path={'applications?page=' + page}>
          {(data) => (
            <>
              {!data.items.length ? (
                <Empty icon={Blocks} title="No applications yet">
                  <p>Register an application to issue it a Client ID and Client Secret.</p>
                </Empty>
              ) : (
                <div className="ad-apps">
                  {data.items.map((app) => (
                    <Link key={app.id} to={'/admin/applications/' + app.id} className="ad-app">
                      <AppMark app={app} />
                      <div className="ad-app-body">
                        <div className="ad-app-name">
                          <strong>{app.name}</strong>
                          <Badge tone={app.enabled ? 'good' : 'bad'}>
                            {app.enabled ? 'Active' : 'Disabled'}
                          </Badge>
                        </div>
                        <code>{app.id}</code>
                        <p>
                          {host(app.website)} · {app.scopes.join(', ')}
                        </p>
                      </div>
                      <ChevronRight size={16} />
                    </Link>
                  ))}
                </div>
              )}
              <Pager page={data} onPage={setPage} />
            </>
          )}
        </Resource>
      </section>
    </>
  )
}

const controls: Record<
  AppAction,
  { label: string; detail: string; icon: LucideIcon; danger?: boolean }
> = {
  DISABLE: {
    label: 'Disable application',
    icon: ShieldOff,
    danger: true,
    detail:
      'New sign-ins through this application will stop immediately. Existing app sessions are unaffected. You can enable it again at any time.',
  },
  ENABLE: {
    label: 'Enable application',
    icon: ShieldCheck,
    detail: 'Allow users to sign in to this application again.',
  },
  ROTATE: {
    label: 'Rotate client secret',
    icon: RotateCw,
    danger: true,
    detail:
      'The current secret stops working immediately. Update the application’s private server configuration with the new secret.',
  },
}

function Manage({
  app,
  reload,
  onSecret,
}: {
  app: RegisteredApp
  reload: () => void
  onSecret: (secret: string) => void
}) {
  const { send, notify } = useSession()
  const [choice, setChoice] = useState<AppAction>()
  const actions: AppAction[] = app.enabled ? ['ROTATE', 'DISABLE'] : ['ENABLE', 'ROTATE']
  return (
    <section className="ad-card">
      <h2>Manage</h2>
      <p className="ad-sub">Changes require a fresh authenticator code.</p>
      <div className="ad-action-list">
        <Link to={'/admin/applications/' + app.id + '/edit'}>
          <Pencil size={16} />
          Edit details
          <ChevronRight size={14} />
        </Link>
        {actions.map((key) => {
          const { label, icon: Icon, danger } = controls[key]
          return (
            <button key={key} type="button" className={danger ? 'danger' : undefined} onClick={() => setChoice(key)}>
              <Icon size={16} />
              {label}
              <ChevronRight size={14} />
            </button>
          )
        })}
      </div>
      <p className="ad-note">
        Disabling an application or rotating its secret also invalidates any pending authorization
        requests.
      </p>
      {choice && (
        <ConfirmAction
          title={controls[choice].label + '?'}
          label={controls[choice].label}
          danger={controls[choice].danger}
          description={
            <>
              <strong className="break-all">{app.name}</strong>
              <br />
              {controls[choice].detail}
            </>
          }
          onCancel={() => setChoice(undefined)}
          onConfirm={async (code) => {
            const result = await send(`/admin/applications/${app.id}/status`, {
              action: choice,
              revision: app.revision,
              code,
            })
            setChoice(undefined)
            notify(
              choice === 'ROTATE'
                ? 'Client secret rotated.'
                : choice === 'DISABLE'
                  ? 'Application disabled.'
                  : 'Application enabled.',
            )
            if (result.secret) onSecret(result.secret)
            reload()
          }}
        />
      )}
    </section>
  )
}

function SecretDialog({ secret, onClose }: { secret: string; onClose: () => void }) {
  const [saved, setSaved] = useState(false)
  return (
    <Dialog
      title="Copy the client secret"
      description="This secret is shown only once. Store it in the application’s private server configuration, never in frontend code."
      locked={!saved}
      onClose={onClose}
    >
      <div className="ad-secret-box">
        <CopyValue label="Client secret" value={secret} sensitive />
      </div>
      <label className="ad-check">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />
        I have stored this secret safely.
      </label>
      <Button className="mt-4 w-full" disabled={!saved} onClick={onClose}>
        Done
      </Button>
    </Dialog>
  )
}

export function AppDetail() {
  const { id } = useParams()
  const [secret, setSecret] = useState<string>()
  return (
    <>
      <Resource<RegisteredApp> path={'applications/' + encodeURIComponent(id || '')}>
        {(app, reload) => (
          <>
            <PageTitle
              title={app.name}
              description={'OAuth client · ' + app.id}
              back={{ path: '/admin/applications', label: 'All applications' }}
            >
              <Badge tone={app.enabled ? 'good' : 'bad'}>
                {app.enabled ? 'Active' : 'Disabled'}
              </Badge>
            </PageTitle>
            <div className="ad-grid">
              <section className="ad-card">
                <div className="ad-app-head">
                  <AppMark app={app} size={52} />
                  <div>
                    <h2>{app.name}</h2>
                    <a className="ad-text-link" href={app.website} target="_blank" rel="noreferrer">
                      Visit website <ArrowUpRight size={13} />
                    </a>
                  </div>
                </div>
                <dl className="ad-facts">
                  <div>
                    <dt>Callback URL</dt>
                    <dd>
                      <code>{app.callback}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>Scopes</dt>
                    <dd>{app.scopes.join(', ')}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>
                      <When value={app.createdAt} />
                    </dd>
                  </div>
                  <div>
                    <dt>Last updated</dt>
                    <dd>
                      <When value={app.updatedAt} />
                    </dd>
                  </div>
                </dl>
                <CopyValue label="Client ID" value={app.id} />
              </section>
              <Manage app={app} reload={reload} onSecret={setSecret} />
            </div>
          </>
        )}
      </Resource>
      {secret && <SecretDialog secret={secret} onClose={() => setSecret(undefined)} />}
    </>
  )
}

const SCOPES = [
  { id: 'openid', label: 'openid', detail: 'Required. Verify the user’s identity.', fixed: true },
  { id: 'profile', label: 'profile', detail: 'Read the user’s name.' },
  { id: 'email', label: 'email', detail: 'Read the user’s email address.' },
]

function validUrl(value: string) {
  try {
    const url = new URL(value)
    return (
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && window.location.protocol === 'http:')) &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !value.includes('*') &&
      !value.includes(',')
    )
  } catch {
    return false
  }
}

const appSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter an application name.')
    .max(64, 'Use 64 characters or fewer.'),
  website: z
    .string()
    .trim()
    .min(1, 'Enter the website URL.')
    .max(1000, 'Use 1000 characters or fewer.')
    .refine(validUrl, 'Enter a valid HTTPS URL without credentials, a fragment or a wildcard.'),
  callback: z
    .string()
    .trim()
    .min(1, 'Enter the callback URL.')
    .max(1000, 'Use 1000 characters or fewer.')
    .refine(validUrl, 'Enter a valid HTTPS URL without credentials, a fragment or a wildcard.'),
  code: verificationCode,
})

function AppFormPage({ app }: { app?: RegisteredApp }) {
  const action = useAction()
  const { send, notify } = useSession()
  const navigate = useNavigate()
  const file = useRef<HTMLInputElement>(null)
  const [logo, setLogo] = useState<string | null>(app?.logo ?? null)
  const [logoError, setLogoError] = useState('')
  const [scopes, setScopes] = useState<string[]>(app?.scopes ?? ['openid', 'profile', 'email'])
  const [code, setCode] = useState('')
  const [created, setCreated] = useState<AppResult>()

  async function choose(input: File | undefined) {
    if (!input) return
    setLogoError('')
    try {
      setLogo(await makeAvatar(input))
    } catch {
      setLogoError('Choose a square JPG, PNG or WebP image under 5 MB.')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  function toggle(scope: string) {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    )
  }

  return (
    <>
      <PageTitle
        title={app ? 'Edit application' : 'Register application'}
        description={
          app
            ? 'Update how this application appears and which user data it may request.'
            : 'Create credentials for a trusted website that will use Chetqn Auth.'
        }
        back={{
          path: app ? '/admin/applications/' + app.id : '/admin/applications',
          label: app ? 'Back to application' : 'All applications',
        }}
      />
      <form
        className="ad-form"
        noValidate
        onSubmit={action.submit(appSchema, async (data) => {
          const body: AppForm = {
            name: data.name,
            website: data.website,
            callback: data.callback,
            logo,
            scopes,
          }
          if (app) {
            await send(`/admin/applications/${app.id}`, {
              ...body,
              revision: app.revision,
              code: data.code,
            })
            notify('Application details updated.')
            navigate('/admin/applications/' + app.id, { replace: true })
          } else {
            const result = await send('/admin/applications', { ...body, code: data.code })
            setCreated(result)
          }
        })}
      >
        <section className="ad-card">
          <h2>Application details</h2>
          <p className="ad-sub">
            These values appear on the sign-in screen. The callback URL must match the application
            exactly.
          </p>
          <Field
            action={action}
            name="name"
            label="Application name"
            placeholder="GoLink"
            maxLength={64}
            autoComplete="off"
          />
          <div className="ad-form-grid">
            <Field
              action={action}
              name="website"
              label="Website URL"
              type="url"
              placeholder="https://golink.example.com"
              maxLength={1000}
              autoComplete="off"
              spellCheck={false}
            />
            <Field
              action={action}
              name="callback"
              label="Callback URL"
              type="url"
              placeholder="https://golink.example.com/callback"
              maxLength={1000}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="ad-logo-row">
            <label className="ad-logo-field">
              <span className="ad-logo-empty">
                {logo ? <img alt="" src={logo} /> : <Upload size={17} />}
              </span>
              <span>
                <strong>Application logo</strong>
                <small>Square JPG, PNG or WebP. Resized to 256 × 256.</small>
              </span>
              <span>{logo ? 'Replace' : 'Choose logo'}</span>
              <input
                ref={file}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Application logo"
                onChange={(event) => void choose(event.target.files?.[0])}
              />
            </label>
            {logo && (
              <Button type="button" size="sm" variant="outline" onClick={() => setLogo(null)}>
                <X size={14} />
                Remove
              </Button>
            )}
          </div>
          {logoError && (
            <p className="field-error" role="alert">
              {logoError}
            </p>
          )}
        </section>
        <section className="ad-card">
          <h2>Data access</h2>
          <p className="ad-sub">OpenID Connect scopes this application may request.</p>
          <div className="ad-scopes">
            {SCOPES.map((scope) => (
              <label className="ad-scope" key={scope.id}>
                <input
                  type="checkbox"
                  checked={scopes.includes(scope.id)}
                  disabled={scope.fixed}
                  onChange={() => toggle(scope.id)}
                />
                <span>
                  <strong>{scope.label}</strong>
                  <small>{scope.detail}</small>
                </span>
              </label>
            ))}
          </div>
        </section>
        <section className="ad-card">
          <h2>Confirm with authenticator</h2>
          <p className="ad-sub">
            Use a fresh six-digit code. If you just used one, wait for it to change.
          </p>
          <CodeField action={action} value={code} onChange={setCode} />
          <FormError message={action.error} />
          <Button type="submit" busy={action.pending} className="mt-6">
            {app ? 'Save changes' : 'Register application'}
          </Button>
        </section>
      </form>
      {created?.secret && (
        <SecretDialog
          secret={created.secret}
          onClose={() =>
            navigate('/admin/applications/' + created.application.id, { replace: true })
          }
        />
      )}
    </>
  )
}

export function RegistrationPage() {
  const { id } = useParams()
  if (!id) return <AppFormPage />
  return (
    <Resource<RegisteredApp> path={'applications/' + encodeURIComponent(id)}>
      {(app) => <AppFormPage app={app} />}
    </Resource>
  )
}
