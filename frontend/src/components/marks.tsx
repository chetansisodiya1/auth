export function Monogram({ size = 38 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" fill="currentColor">
      <path d="M55.3 20A28 28 0 1 0 30 60H34L39.5 49H30A17 17 0 1 1 42 20Z M32 24H44L62 60H49.5L38 36.5L33.5 45H21Z" />
    </svg>
  )
}

export function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g stroke="none">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.05-3.71 1.05a6.6 6.6 0 0 1-6.17-4.56H2.14v2.84A11 11 0 0 0 12 23Z"
        />
        <path fill="#FBBC05" d="M5.83 14.07a6.6 6.6 0 0 1 0-4.14V7.09H2.14a11 11 0 0 0 0 9.82Z" />
        <path
          fill="#EA4335"
          d="M12 5.37c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.6 10.6 0 0 0 12 1a11 11 0 0 0-9.86 6.09l3.69 2.84A6.6 6.6 0 0 1 12 5.37Z"
        />
      </g>
    </svg>
  )
}

export function GitHubIcon() {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        fill="currentColor"
        stroke="none"
        d="M12 .9a11.4 11.4 0 0 0-3.6 22.22c.57.1.78-.25.78-.55v-2.14c-3.19.69-3.86-1.36-3.86-1.36-.52-1.33-1.27-1.68-1.27-1.68-1.03-.71.08-.69.08-.69 1.14.08 1.75 1.18 1.75 1.18 1.02 1.75 2.67 1.24 3.33.95.1-.74.4-1.24.72-1.52-2.54-.29-5.2-1.26-5.2-5.64 0-1.24.44-2.26 1.17-3.06-.12-.29-.51-1.45.11-3.03 0 0 .96-.3 3.14 1.17a10.95 10.95 0 0 1 5.72 0c2.17-1.47 3.13-1.17 3.13-1.17.63 1.58.24 2.74.12 3.03a4.4 4.4 0 0 1 1.17 3.06c0 4.39-2.68 5.35-5.23 5.63.41.35.78 1.05.78 2.12v3.14c0 .3.21.66.79.55A11.4 11.4 0 0 0 12 .9Z"
      />
    </svg>
  )
}

export function EmailIcon() {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <rect x="2.4" y="4.5" width="19.2" height="15" rx="3.2" />
      <path d="m3.1 6.8 7.6 5.5q1.3 1 2.6 0l7.6-5.5" />
    </svg>
  )
}

export function NotesIcon() {
  return (
    <span className="grid size-10 place-items-center rounded-[11px] bg-[#f5b644] text-[#292117]">
      <svg
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4.5 1.8h11l5 5v15.4h-16Z M15.5 1.8v5h5 M8.5 11.2H16m-7.5 4H16m-7.5 4H13" />
      </svg>
    </span>
  )
}
