import { AppWindow, Link2, NotebookPen, type LucideIcon } from 'lucide-react'
import { Monogram } from './marks'

type AppMark = {
  logo?: string | null
  icon?: 'notes' | 'link' | 'app'
}

export function ApplicationMark({ application }: { application: AppMark }) {
  const { logo, icon } = application
  const Icon = icon === 'notes' ? NotebookPen : icon === 'link' ? Link2 : AppWindow
  return logo ? (
    <img alt="" src={logo} className="application-mark" />
  ) : (
    <span aria-hidden="true" className="application-mark" data-icon={icon}>
      <Icon strokeWidth={1.8} />
    </span>
  )
}

export function Halo() {
  return (
    <svg className="brand-halo" aria-hidden="true" viewBox="0 0 320 320" fill="none">
      <g stroke="currentColor" strokeWidth=".8">
        <circle cx="160" cy="160" r="63" opacity=".26" />
        <circle cx="160" cy="160" r="85" opacity=".23" />
        <circle cx="160" cy="160" r="130" opacity=".17" />
        <g opacity=".6" transform="rotate(-90 160 160)">
          <circle
            cx="160"
            cy="160"
            r="99.6"
            strokeWidth="2.8"
            pathLength="136"
            strokeDasharray=".17 .83"
          />
          <circle
            cx="160"
            cy="160"
            r="98.5"
            strokeWidth="5"
            pathLength="136"
            strokeDasharray=".17 3.83"
          />
          <circle
            cx="160"
            cy="160"
            r="96.5"
            strokeWidth="9"
            pathLength="136"
            strokeDasharray=".17 16.83"
          />
        </g>
      </g>
      <g fill="currentColor">
        <circle cx="77.85" cy="138" r="2.15" />
        <circle cx="275" cy="99.3" r="2.2" />
        <circle cx="213" cy="126" r="1.75" />
      </g>
    </svg>
  )
}

export function BrandTile({ icon: Icon }: { icon?: LucideIcon }) {
  return (
    <div className="brand-tile" aria-hidden="true">
      <Monogram size={40} />
      {Icon && (
        <span className="step-badge">
          <Icon size={17.5} strokeWidth={1.95} />
        </span>
      )}
    </div>
  )
}

export function ConnectedMarks({ application }: { application: AppMark }) {
  return (
    <div className="connected-marks" aria-hidden="true">
      <BrandTile />
      <span className="bridge-dots" />
      <ApplicationMark application={application} />
    </div>
  )
}
