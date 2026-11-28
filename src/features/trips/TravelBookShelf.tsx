import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Trip } from '../../domain/entities'
import { bookCoverThemeForStatus, formatBookDateRange, orderBooksForShelf } from '../../ui/book-cover-theme'
import './travel-bookshelf.css'

export default function TravelBookShelf({ trips, loading }: { trips: Trip[]; loading: boolean }) {
  const ordered = useMemo(() => orderBooksForShelf(trips), [trips])
  const [activeIndex, setActiveIndex] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    setActiveIndex((current) => (ordered.length === 0 ? 0 : Math.min(current, ordered.length - 1)))
  }, [ordered.length])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const scrollToBook = (index: number): void => {
    const clamped = Math.max(0, Math.min(index, ordered.length - 1))
    setActiveIndex(clamped)
    const target = itemRefs.current[clamped]
    target?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }

  const syncActiveFromScroll = (): void => {
    if (rafRef.current !== null) return
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null
      const track = trackRef.current
      if (!track || ordered.length <= 1) return
      const centerX = track.scrollLeft + track.clientWidth / 2
      let nearestIndex = 0
      let nearestDistance = Number.POSITIVE_INFINITY
      itemRefs.current.forEach((node, index) => {
        if (!node || index >= ordered.length) return
        const nodeCenter = node.offsetLeft + node.offsetWidth / 2
        const distance = Math.abs(nodeCenter - centerX)
        if (distance < nearestDistance) {
          nearestDistance = distance
          nearestIndex = index
        }
      })
      setActiveIndex(nearestIndex)
    })
  }

  if (loading) return null

  if (ordered.length === 0) {
    return (
      <section className="bookshelf-stage" aria-label="Libreria dei diari di viaggio">
        <div className="bookshelf-empty-wrap">
          <Link to="/trips/new" className="bookshelf-volume bookshelf-volume-moss is-active bookshelf-empty-volume">
            <span className="bookshelf-volume-spine" aria-hidden="true" />
            <span className="bookshelf-volume-band" aria-hidden="true" />
            <span className="bookshelf-volume-seal" aria-hidden="true">
              DTA
            </span>
            <span className="bookshelf-volume-copy">
              <small>Nuovo diario</small>
              <strong>Il primo viaggio</strong>
              <em>Tocca per iniziare a scriverlo</em>
            </span>
            <span className="bookshelf-volume-foot">Offline · Privato</span>
          </Link>
        </div>
        <div className="bookshelf-plank" aria-hidden="true" />
      </section>
    )
  }

  const activeTrip = ordered[activeIndex] ?? ordered[0]
  const activeTheme = bookCoverThemeForStatus(activeTrip.status)

  return (
    <section className="bookshelf-stage" aria-label="Libreria dei diari di viaggio">
      <div className="bookshelf-header">
        <div>
          <p className="eyebrow">La tua libreria</p>
          <h2>Scegli un diario da aprire</h2>
        </div>
        {ordered.length > 1 && (
          <div className="bookshelf-step-controls">
            <button
              type="button"
              className="bookshelf-arrow"
              disabled={activeIndex === 0}
              onClick={() => scrollToBook(activeIndex - 1)}
              aria-label="Viaggio precedente sullo scaffale"
            >
              ←
            </button>
            <button
              type="button"
              className="bookshelf-arrow"
              disabled={activeIndex === ordered.length - 1}
              onClick={() => scrollToBook(activeIndex + 1)}
              aria-label="Viaggio successivo sullo scaffale"
            >
              →
            </button>
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        className="bookshelf-track"
        onScroll={syncActiveFromScroll}
        role="region"
        aria-label="Volumi di viaggio scorrevoli"
      >
        {ordered.map((trip, index) => {
          const theme = bookCoverThemeForStatus(trip.status)
          const isActive = index === activeIndex
          const offset = index - activeIndex
          const tiltClass = offset < 0 ? 'is-left' : offset > 0 ? 'is-right' : 'is-active'
          return (
            <button
              key={trip.id}
              ref={(node) => {
                itemRefs.current[index] = node
              }}
              type="button"
              className={`bookshelf-volume bookshelf-volume-${theme.tone} ${tiltClass}`}
              aria-pressed={isActive}
              aria-label={`${trip.title}, ${theme.statusLabel}`}
              onClick={() => scrollToBook(index)}
            >
              <span className="bookshelf-volume-spine" aria-hidden="true" />
              <span className="bookshelf-volume-band" aria-hidden="true" />
              <span className={`bookshelf-volume-ribbon bookshelf-ribbon-${theme.tone}`} aria-hidden="true" />
              <span className="bookshelf-volume-top">
                <span className="bookshelf-volume-seal" aria-hidden="true">
                  DTA
                </span>
                <span className="bookshelf-volume-status">{theme.statusLabel}</span>
              </span>
              <span className="bookshelf-volume-copy">
                <strong>{trip.title}</strong>
                {trip.subtitle && <em>{trip.subtitle}</em>}
              </span>
              <span className="bookshelf-volume-foot">{formatBookDateRange(trip.startDate, trip.endDate)}</span>
            </button>
          )
        })}
      </div>

      <div className="bookshelf-plank" aria-hidden="true" />

      <div className="bookshelf-dock" aria-live="polite">
        <div className="bookshelf-dock-meta">
          <p className="eyebrow">{activeTheme.ribbonLabel}</p>
          <strong>{activeTrip.title}</strong>
          <span>{formatBookDateRange(activeTrip.startDate, activeTrip.endDate)}</span>
        </div>
        <div className="bookshelf-dock-actions">
          <Link className="trip-primary-action" to={`/trips/${activeTrip.id}/book`}>
            Apri diario
          </Link>
          <Link className="trip-secondary-action" to={`/trips/${activeTrip.id}`}>
            Pianifica
          </Link>
        </div>
      </div>

      {ordered.length > 1 && (
        <div className="bookshelf-dots" role="tablist" aria-label="Seleziona volume">
          {ordered.map((trip, index) => (
            <button
              key={trip.id}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-label={`Mostra ${trip.title}`}
              className={index === activeIndex ? 'bookshelf-dot is-active' : 'bookshelf-dot'}
              onClick={() => scrollToBook(index)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
