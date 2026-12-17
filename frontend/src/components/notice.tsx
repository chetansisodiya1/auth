import { useEffect } from 'react'
import { X } from 'lucide-react'
import { Button } from './ui/button'

export function Notice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 5000)
    return () => window.clearTimeout(timer)
  }, [onDismiss])
  return (
    <div
      role="status"
      className="dialog-content fixed top-[max(12px,env(safe-area-inset-top))] left-1/2 z-30 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-xl border bg-card py-1 pr-1 pl-4 text-[14px] shadow-lg"
    >
      {message}
      <Button variant="ghost" size="icon" onClick={onDismiss} aria-label="Dismiss message">
        <X size={15} />
      </Button>
    </div>
  )
}
