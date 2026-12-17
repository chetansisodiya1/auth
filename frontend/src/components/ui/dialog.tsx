import { type ReactNode, useRef } from 'react'
import { Dialog as Primitive } from 'radix-ui'
import { X } from 'lucide-react'
import { Button } from './button'

type DialogProps = {
  title: string
  description?: ReactNode
  children: ReactNode
  onClose: () => void
  locked?: boolean
}

export function Dialog({ title, description, children, onClose, locked }: DialogProps) {
  const trigger = useRef<HTMLElement | null>(null)
  return (
    <Primitive.Root
      open
      onOpenChange={(open) => {
        if (!open && !locked) onClose()
      }}
    >
      <Primitive.Portal>
        <Primitive.Overlay className="dialog-overlay fixed inset-0 z-40 bg-[light-dark(#11111645,#07070a98)] backdrop-blur-[5px]" />
        <Primitive.Content
          onOpenAutoFocus={() => {
            trigger.current = document.activeElement as HTMLElement | null
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
          }}
          {...(!description && { 'aria-describedby': undefined })}
          className="panel dialog-content fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-32px)] w-[min(420px,100%-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain outline-none"
        >
          <Primitive.Title className="pr-6 text-[21px] leading-[1.25] font-semibold tracking-[-.04em] max-sm:text-[19px]">
            {title}
          </Primitive.Title>
          {description && (
            <Primitive.Description className="mt-2 text-[14px] leading-[1.5] text-muted-foreground">
              {description}
            </Primitive.Description>
          )}
          {children}
          <Primitive.Close asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Close"
              disabled={locked}
              className="absolute top-4 right-4"
            >
              <X size={17} />
            </Button>
          </Primitive.Close>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
