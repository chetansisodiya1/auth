import { useRef, useState, type FormEvent } from 'react'
import type { ZodType } from 'zod'
import { ApiError } from './api'
import { useSession } from './session'

export function useAction() {
  const { refresh, notify } = useSession()
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function clear(field?: string) {
    setError('')
    if (field) setErrors((old) => ({ ...old, [field]: '' }))
    else setErrors({})
  }

  async function run(task: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setPending(true)
    clear()
    try {
      await task()
    } catch (cause) {
      if (cause instanceof ApiError && [401, 403, 410].includes(cause.status)) {
        notify(cause.message)
        await refresh()
      }
      setError(
        cause instanceof ApiError ? cause.message : 'Something went wrong. Please try again.',
      )
    } finally {
      running.current = false
      setPending(false)
    }
  }

  function submit<T>(schema: ZodType<T>, task: (data: T) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const form = event.currentTarget
      const result = schema.safeParse(Object.fromEntries(new FormData(form)))
      if (!result.success) {
        const messages: Record<string, string> = {}
        for (const issue of result.error.issues) messages[String(issue.path[0])] ??= issue.message
        setError('')
        setErrors(messages)
        const field = form.elements.namedItem(Object.keys(messages)[0])
        if (field instanceof HTMLElement) field.focus()
        return
      }
      void run(() => task(result.data))
    }
  }
  return { error, errors, pending, clear, run, submit }
}

export type Action = ReturnType<typeof useAction>
