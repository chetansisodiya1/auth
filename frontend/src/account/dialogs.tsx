import { useRef, useState } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, FormError, PasswordPair, Submit } from '@/components/fields'
import { useAction } from '@/lib/use-action'
import { useSession } from '@/lib/session'
import type { Account } from '@/lib/contracts'
import { changePasswordSchema, name, resetSchema } from '@/lib/validation'
import { Avatar } from './rows'
import { makeAvatar } from './photo'

type CloseProps = { onClose: () => void }

export function EditProfile({ user, onClose }: CloseProps & { user: Account }) {
  const [avatar, setAvatar] = useState(user.avatar)
  const [photoError, setPhotoError] = useState('')
  const [processing, setProcessing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const action = useAction()
  const { send, update, notify } = useSession()
  async function choose(file: File) {
    setProcessing(true)
    setPhotoError('')
    try {
      setAvatar(await makeAvatar(file))
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Could not load this file.')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <Dialog title="Edit profile" onClose={onClose} locked={action.pending}>
      <form
        noValidate
        onSubmit={action.submit(z.object({ name }), async (data) => {
          update(await send('/account/profile', { ...data, avatar }))
          notify('Profile updated.')
          onClose()
        })}
      >
        <div className="mt-5 flex items-center gap-4">
          <Avatar name={user.name} avatar={avatar} />
          <input
            type="file"
            hidden
            ref={input}
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void choose(file)
              event.target.value = ''
            }}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                busy={processing}
                onClick={() => input.current?.click()}
              >
                {avatar ? 'Change photo' : 'Add photo'}
              </Button>
              {avatar && (
                <button
                  type="button"
                  className="inline-link text-sm text-muted-foreground"
                  disabled={processing}
                  onClick={() => {
                    setAvatar(null)
                    setPhotoError('')
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">Square JPG, PNG or WebP</p>
          </div>
        </div>
        <FormError message={photoError} />
        <Field
          name="name"
          label="Full name"
          autoComplete="name"
          maxLength={80}
          action={action}
          defaultValue={user.name}
        />
        <Field
          name="email"
          label="Email address"
          type="email"
          value={user.email}
          action={action}
          readOnly
          disabled
        />
        <Submit action={action} disabled={processing}>
          Save changes
        </Submit>
      </form>
    </Dialog>
  )
}

export function PasswordDialog({ hasPassword, onClose }: CloseProps & { hasPassword: boolean }) {
  const action = useAction()
  const { send, update, notify } = useSession()
  const schema = hasPassword
    ? changePasswordSchema
    : resetSchema.safeExtend({ currentPassword: z.string().default('') })
  const title = hasPassword ? 'Change password' : 'Set password'
  return (
    <Dialog
      title={title}
      description="Use at least 12 characters."
      onClose={onClose}
      locked={action.pending}
    >
      <form
        noValidate
        onSubmit={action.submit(schema, async ({ currentPassword, password }) => {
          update(await send('/account/password', { currentPassword, password }))
          notify('Password updated.')
          onClose()
        })}
      >
        {hasPassword && (
          <Field
            name="currentPassword"
            label="Current password"
            type="password"
            placeholder="Enter your password"
            autoComplete="current-password"
            action={action}
          />
        )}
        <PasswordPair action={action} />
        <Submit action={action}>{title}</Submit>
      </form>
    </Dialog>
  )
}

export function SignOutDialog({ onClose }: CloseProps) {
  const action = useAction()
  const { send, finish } = useSession()
  return (
    <Dialog
      title="Sign out everywhere?"
      description="You’ll be signed out of all devices, including this one. Sign in again to access your account."
      onClose={onClose}
      locked={action.pending}
    >
      <FormError message={action.error} />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={action.pending}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          busy={action.pending}
          onClick={() =>
            action.run(async () =>
              finish(await send('/account/logout-all', {}), 'Signed out of all devices.'),
            )
          }
        >
          Sign out everywhere
        </Button>
      </div>
    </Dialog>
  )
}
