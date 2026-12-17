import { useId, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import type { OverviewData } from './types'

const monthDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

function dateLabel(date: string) {
  return monthDay.format(new Date(date + 'T00:00:00Z'))
}

// Adjacent slopes use a harmonic mean. At a local extremum the tangent
// is horizontal so interpolation never invents a peak or a negative count.
function growthLine(points: { x: number; y: number }[]) {
  if (!points.length) return ''
  const deltas = points.slice(1).map(({ y }, i) => y - points[i].y)
  const tangents = points.map((_, i) => {
    if (i === 0) return deltas[0]
    if (i === points.length - 1) return deltas[i - 1]
    const a = deltas[i - 1]
    const b = deltas[i]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return points
    .map(({ x, y }, i) => {
      if (i === 0) return `M${x} ${y}`
      const prev = points[i - 1]
      const third = (x - prev.x) / 3
      return `C${prev.x + third} ${prev.y + tangents[i - 1] / 3} ${x - third} ${y - tangents[i] / 3} ${x} ${y}`
    })
    .join(' ')
}

export function Growth({ days }: { days: OverviewData['growth'] }) {
  const gradient = useId()
  const [selected, setSelected] = useState<number>()
  const max = Math.max(1, ...days.map((d) => d.registrations))
  const step = Math.ceil(max / 3)
  const total = days.reduce((sum, d) => sum + d.registrations, 0)
  const points = days.map((d, i) => ({
    x: days.length === 1 ? 50 : (i * 100) / (days.length - 1),
    y: 100 - (d.registrations * 100) / (step * 3),
  }))
  const line = growthLine(points)
  const active = selected === undefined ? undefined : days[selected]
  const marker = points[selected ?? days.length - 1]
  const ticks = Array.from(
    new Set([0, 1, 2, 3, 4].map((n) => Math.floor((n * (days.length - 1)) / 4))),
  )
  return (
    <section className="ad-card ad-growth">
      <div className="ad-card-title">
        <h2>New users</h2>
        <span>
          <CalendarDays size={14} /> Last 14 days · UTC
        </span>
      </div>
      {days.length > 0 && (
        <div className="ad-chart-summary" aria-live="polite">
          {active ? (
            <>
              <strong>{active.registrations.toLocaleString()}</strong> on {dateLabel(active.date)}
            </>
          ) : (
            <>
              <strong>{total.toLocaleString()}</strong>{' '}
              {total === 1 ? 'registration' : 'registrations'}
            </>
          )}
        </div>
      )}
      {!days.length ? (
        <p className="ad-chart-empty">No registration data available.</p>
      ) : (
        <div className="ad-chart" role="group" aria-label="Daily registrations">
          <div className="ad-scale" aria-hidden="true">
            {[3, 2, 1, 0].map((n) => (
              <span key={n}>{(n * step).toLocaleString()}</span>
            ))}
          </div>
          <div className="ad-plot">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".17" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((i) => (
                <line
                  key={i}
                  x1="0"
                  y1={(i * 100) / 3}
                  x2="100"
                  y2={(i * 100) / 3}
                  stroke="currentColor"
                  opacity=".18"
                  strokeDasharray="2 4"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {points.length > 1 && (
                <>
                  <path d={line + ' L100 100 H0 Z'} fill={`url(#${gradient})`} />
                  <path
                    d={line}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
            </svg>
            {marker && (
              <span className="ad-point" style={{ left: marker.x + '%', top: marker.y + '%' }} />
            )}
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                aria-label={
                  dateLabel(d.date) +
                  ', ' +
                  d.registrations +
                  (d.registrations === 1 ? ' registration' : ' registrations')
                }
                aria-pressed={selected === i}
                onMouseEnter={() => setSelected(i)}
                onMouseLeave={() => setSelected(undefined)}
                onFocus={() => setSelected(i)}
                onBlur={() => setSelected(undefined)}
                onClick={() => setSelected(i)}
              />
            ))}
            <div className="ad-axis" aria-hidden="true">
              {ticks.map((i) => (
                <span key={i} style={{ left: points[i].x + '%' }}>
                  {dateLabel(days[i].date)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
