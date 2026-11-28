import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { TravelBook } from '../../application/travel-book/travel-book-application'
import { bookCoverThemeForStatus, formatBookDateRange } from '../../ui/book-cover-theme'
import { useApplicationServices } from '../../ui/application-context'
import TravelBookMediaGallery from './TravelBookMediaGallery'
import './travel-book.css'

type MobilePageSection = 'all' | 'diary' | 'memories'
type TurnDirection = 'cover-open' | 'next' | 'prev'

interface TurnAnimation {
  direction: TurnDirection
  key: number
}

interface SwipeGesture {
  pointerId: number
  startX: number
  startY: number
  horizontalLocked: boolean
  aborted: boolean
}

const IOS_EDGE_GUARD_PX = 24
const SWIPE_LOCK_THRESHOLD_PX = 16
const SWIPE_COMMIT_THRESHOLD_PX = 52

function formatDate(value: string | undefined): string {
  if (!value) return 'Data da definire'
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, day),
  )
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('button, a, input, textarea, select, video'))
}

export default function TravelBookPage() {
  const { travelBook: travelBookApplication } = useApplicationServices('travelBook')
  const { tripId } = useParams<{ tripId: string }>()
  const [book, setBook] = useState<TravelBook>()
  const [bookOpen, setBookOpen] = useState(false)
  const [chapterIndex, setChapterIndex] = useState(0)
  const [mobileSection, setMobileSection] = useState<MobilePageSection>('all')
  const [turn, setTurn] = useState<TurnAnimation | null>(null)
  const [dragTiltDeg, setDragTiltDeg] = useState(0)
  const [coverPeekDeg, setCoverPeekDeg] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const swipeRef = useRef<SwipeGesture | null>(null)
  const turnKeyRef = useRef(0)

  const triggerTurn = useCallback((direction: TurnDirection) => {
    turnKeyRef.current += 1
    setTurn({ direction, key: turnKeyRef.current })
  }, [])

  const openBook = useCallback(() => {
    setCoverPeekDeg(0)
    setBookOpen((wasOpen) => {
      if (wasOpen) return true
      triggerTurn('cover-open')
      return true
    })
  }, [triggerTurn])

  const closeBook = useCallback(() => {
    setBookOpen(false)
    setTurn(null)
    setDragTiltDeg(0)
    setCoverPeekDeg(0)
  }, [])

  const goToChapter = useCallback(
    (nextIndex: number) => {
      if (!book || book.chapters.length === 0) return
      const clamped = Math.max(0, Math.min(nextIndex, book.chapters.length - 1))
      setChapterIndex((current) => {
        if (clamped === current) return current
        triggerTurn(clamped > current ? 'next' : 'prev')
        return clamped
      })
      setMobileSection('all')
    },
    [book, triggerTurn],
  )

  useEffect(() => {
    if (!tripId) {
      setError('Identificatore del viaggio mancante.')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    void travelBookApplication
      .loadTravelBook(tripId)
      .then((value) => {
        if (!cancelled) {
          setBook(value)
          setChapterIndex(0)
          setBookOpen(false)
          setMobileSection('all')
          setTurn(null)
          setCoverPeekDeg(0)
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Impossibile aprire il libro di viaggio.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [travelBookApplication, tripId])

  useEffect(() => {
    if (!book || book.chapters.length === 0) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, select, button, a, video')) return
      if (!bookOpen) {
        if (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openBook()
        }
        return
      }
      if (event.key === 'ArrowLeft') goToChapter(chapterIndex - 1)
      if (event.key === 'ArrowRight') goToChapter(chapterIndex + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [book, bookOpen, chapterIndex, goToChapter, openBook])

  const handlePointerDown = (event: PointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.clientX < IOS_EDGE_GUARD_PX) return
    if (isInteractiveTarget(event.target)) return
    swipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      horizontalLocked: false,
      aborted: false,
    }
  }

  const handlePointerMove = (event: PointerEvent<HTMLElement>): void => {
    const gesture = swipeRef.current
    if (!gesture || gesture.pointerId !== event.pointerId || gesture.aborted) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (!gesture.horizontalLocked) {
      if (Math.abs(dy) > SWIPE_LOCK_THRESHOLD_PX && Math.abs(dy) > Math.abs(dx)) {
        gesture.aborted = true
        setDragTiltDeg(0)
        setCoverPeekDeg(0)
        return
      }
      if (Math.abs(dx) > SWIPE_LOCK_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.35) {
        gesture.horizontalLocked = true
      } else {
        return
      }
    }

    if (!bookOpen && book && book.chapters.length > 0) {
      // Dragging left on the closed hardcover physically swings the cover open in real time.
      const peek = dx < 0 ? Math.max(-58, (dx / 180) * 58) : Math.min(8, (dx / 180) * 8)
      setCoverPeekDeg(peek)
      return
    }
    const clamped = Math.max(-14, Math.min(14, (dx / 180) * 14))
    setDragTiltDeg(clamped)
  }

  const finishPointerGesture = (event: PointerEvent<HTMLElement>, cancelled: boolean): void => {
    const gesture = swipeRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    swipeRef.current = null
    setDragTiltDeg(0)
    setCoverPeekDeg(0)
    if (cancelled || gesture.aborted || !gesture.horizontalLocked || !book || book.chapters.length === 0) return

    const dx = event.clientX - gesture.startX
    if (!bookOpen) {
      if (dx <= -SWIPE_COMMIT_THRESHOLD_PX) openBook()
      return
    }
    if (dx <= -SWIPE_COMMIT_THRESHOLD_PX && chapterIndex < book.chapters.length - 1) {
      goToChapter(chapterIndex + 1)
    } else if (dx >= SWIPE_COMMIT_THRESHOLD_PX) {
      if (chapterIndex > 0) goToChapter(chapterIndex - 1)
      else closeBook()
    }
  }

  if (loading) {
    return (
      <p className="travel-book-feedback" role="status">
        Apro il libro…
      </p>
    )
  }

  if (!book) {
    return (
      <section className="travel-book-shell">
        <p className="travel-book-feedback travel-book-error" role="alert">
          {error || 'Libro di viaggio non disponibile.'}
        </p>
        <Link className="travel-book-back" to="/">
          Torna ai viaggi
        </Link>
      </section>
    )
  }

  const theme = bookCoverThemeForStatus(book.status)
  const chapter = book.chapters[chapterIndex]
  const progress = book.chapters.length ? ((chapterIndex + 1) / book.chapters.length) * 100 : 0
  const stackThicknessPx = Math.min(16, Math.max(8, 6 + book.chapters.length))
  const remainingPagesPx = book.chapters.length
    ? Math.max(4, Math.round(((book.chapters.length - chapterIndex) / book.chapters.length) * stackThicknessPx))
    : 4
  const hasNextChapter = chapterIndex < book.chapters.length - 1

  return (
    <article
      className={`travel-book-shell travel-book-tone-${theme.tone}`}
      aria-labelledby="travel-book-title"
      style={
        {
          '--book-stack-px': `${stackThicknessPx}px`,
          '--book-remaining-px': `${remainingPagesPx}px`,
          '--book-drag-deg': `${dragTiltDeg.toFixed(2)}deg`,
          '--cover-peek-deg': `${coverPeekDeg.toFixed(2)}deg`,
        } as CSSProperties
      }
    >
      <div className="travel-book-topbar">
        <Link className="travel-book-back" to={`/trips/${book.tripId}`}>
          ← Torna al viaggio
        </Link>
        {bookOpen && book.chapters.length > 0 && (
          <button type="button" className="travel-book-cover-toggle" onClick={closeBook}>
            Chiudi copertina
          </button>
        )}
      </div>

      {!bookOpen ? (
        <section
          className="travel-book-closed-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishPointerGesture(event, false)}
          onPointerCancel={(event) => finishPointerGesture(event, true)}
        >
          <div className={`travel-book-closed-volume ${coverPeekDeg !== 0 ? 'is-peeking' : ''}`}>
            <div className="travel-book-desk-shadow" aria-hidden="true" />
            <div className="travel-book-closed-back" aria-hidden="true" />
            <div className="travel-book-closed-spine" aria-hidden="true" />
            <div className="travel-book-closed-pages" aria-hidden="true" />

            {/* First cream paper sheet peeking underneath when the user drags the hardcover */}
            <div className="travel-book-underpage" aria-hidden="true">
              {book.chapters[0] && (
                <>
                  <span>{formatDate(book.chapters[0].date)}</span>
                  <strong>{book.chapters[0].title ?? `Giorno ${book.chapters[0].sequence}`}</strong>
                </>
              )}
            </div>

            <span className={`travel-book-ribbon travel-book-ribbon-${theme.tone}`} aria-hidden="true" />

            <header
              className={`travel-book-cover travel-book-cover-${theme.tone}`}
              onClick={book.chapters.length > 0 ? openBook : undefined}
            >
              <span className="travel-book-cover-spine-ridge" aria-hidden="true" />
              <span className="travel-book-cover-band" aria-hidden="true" />
              <span className="travel-book-corner travel-book-corner-tl" aria-hidden="true" />
              <span className="travel-book-corner travel-book-corner-tr" aria-hidden="true" />
              <span className="travel-book-corner travel-book-corner-bl" aria-hidden="true" />
              <span className="travel-book-corner travel-book-corner-br" aria-hidden="true" />

              <div className="travel-book-cover-top">
                <span className="travel-book-cover-seal" aria-hidden="true">
                  DTA
                </span>
                <span className="travel-book-cover-status">{theme.statusLabel}</span>
              </div>

              <div className="travel-book-cover-inner">
                <p className="eyebrow">Libro di viaggio</p>
                <h1 id="travel-book-title">{book.title}</h1>
                {book.subtitle && <p className="travel-book-subtitle">{book.subtitle}</p>}
                <div className="travel-book-cover-ornament" aria-hidden="true">
                  <span />
                  <i>✦</i>
                  <span />
                </div>
                <p className="travel-book-range">{formatBookDateRange(book.startDate, book.endDate)}</p>
              </div>

              <div className="travel-book-cover-footer">
                {book.chapters.length > 0 ? (
                  <>
                    <p className="travel-book-cover-count">
                      {book.chapters.length} {book.chapters.length === 1 ? 'capitolo' : 'capitoli'}
                    </p>
                    <button
                      type="button"
                      className="travel-book-open-cta"
                      onClick={(event) => {
                        event.stopPropagation()
                        openBook()
                      }}
                    >
                      Apri il libro →
                    </button>
                  </>
                ) : (
                  <p className="travel-book-cover-count">Pronto per il primo capitolo</p>
                )}
              </div>
            </header>
          </div>

          {book.chapters.length > 0 ? (
            <p className="travel-book-gesture-hint">
              Tocca la copertina o trascina verso sinistra per aprire il diario.
            </p>
          ) : (
            <section className="travel-book-empty">
              <h2>Il libro è pronto per il primo capitolo</h2>
              <p>Aggiungi una giornata al viaggio: diventerà automaticamente una pagina del diario.</p>
              <Link className="travel-book-primary" to={`/trips/${book.tripId}/days/new`}>
                Aggiungi giornata
              </Link>
            </section>
          )}
        </section>
      ) : chapter ? (
        <div className="travel-book-reader">
          <header className="travel-book-open-header">
            <h1 id="travel-book-title">{book.title}</h1>
            <p>{formatBookDateRange(book.startDate, book.endDate)}</p>
          </header>

          <div
            className={`travel-book-desk ${dragTiltDeg !== 0 ? 'is-dragging' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(event) => finishPointerGesture(event, false)}
            onPointerCancel={(event) => finishPointerGesture(event, true)}
          >
            <div className={`travel-book-board travel-book-board-${theme.tone}`}>
              <span className={`travel-book-open-ribbon travel-book-ribbon-${theme.tone}`} aria-hidden="true" />

              <div className="travel-book-mobile-tabs" role="tablist" aria-label="Vista pagina su schermo stretto">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSection === 'all'}
                  className={mobileSection === 'all' ? 'is-active' : ''}
                  onClick={() => setMobileSection('all')}
                >
                  Tutto
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSection === 'diary'}
                  className={mobileSection === 'diary' ? 'is-active' : ''}
                  onClick={() => setMobileSection('diary')}
                >
                  Diario
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileSection === 'memories'}
                  className={mobileSection === 'memories' ? 'is-active' : ''}
                  onClick={() => setMobileSection('memories')}
                >
                  Ricordi{chapter.media.length > 0 ? ` (${chapter.media.length})` : ''}
                </button>
              </div>

              <section
                className={`travel-book-spread travel-book-mobile-${mobileSection}`}
                aria-live="polite"
                aria-label={`Capitolo ${chapterIndex + 1} di ${book.chapters.length}`}
              >
                <div className="travel-book-page travel-book-page-copy" aria-labelledby="travel-book-chapter-title">
                  <span className="travel-book-spine-stitch" aria-hidden="true" />
                  <div className="travel-book-page-kicker">
                    <p className="travel-book-date">{formatDate(chapter.date)}</p>
                    <span className="travel-book-stamp" aria-hidden="true">
                      CAP. {String(chapterIndex + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <p className="travel-book-chapter-number" aria-hidden="true">
                    {String(chapterIndex + 1).padStart(2, '0')}
                  </p>
                  <h2 id="travel-book-chapter-title">{chapter.title ?? `Giorno ${chapter.sequence}`}</h2>
                  {chapter.summary && <p className="travel-book-summary">{chapter.summary}</p>}
                  <div className="travel-book-divider" aria-hidden="true">
                    <span />
                    <i>✦</i>
                    <span />
                  </div>
                  {chapter.journalText ? (
                    <div className="travel-book-journal">{chapter.journalText}</div>
                  ) : (
                    <p className="travel-book-placeholder">Il diario di questa giornata non è ancora stato scritto.</p>
                  )}
                  <Link className="travel-book-edit-link" to={`/trips/${book.tripId}/days/${chapter.dayId}`}>
                    Apri la giornata
                  </Link>
                </div>

                <div className="travel-book-page travel-book-page-media">
                  <TravelBookMediaGallery tripId={book.tripId} dayId={chapter.dayId} media={chapter.media} />
                  {chapter.media.length === 0 && (
                    <div className="travel-book-memory-placeholder" aria-hidden="true">
                      <span>✦</span>
                      <p>Uno spazio per i ricordi di questa giornata</p>
                    </div>
                  )}
                  {hasNextChapter && (
                    <button
                      type="button"
                      className="travel-book-corner-curl"
                      onClick={() => goToChapter(chapterIndex + 1)}
                      aria-label="Volta alla pagina successiva"
                      title="Volta pagina"
                    />
                  )}
                </div>

                {turn && (
                  <div
                    key={turn.key}
                    className={`travel-book-turning-leaf travel-book-turning-${turn.direction} travel-book-turning-${theme.tone}`}
                    aria-hidden="true"
                    onAnimationEnd={() => setTurn(null)}
                  />
                )}
              </section>
            </div>
          </div>

          <nav className="travel-book-chapter-nav" aria-label="Navigazione capitoli">
            <button
              type="button"
              disabled={chapterIndex === 0}
              onClick={() => goToChapter(chapterIndex - 1)}
              aria-label="Capitolo precedente"
            >
              ← <span>Precedente</span>
            </button>
            <div className="travel-book-progress-wrap">
              <span>
                Capitolo {chapterIndex + 1} di {book.chapters.length}
              </span>
              <div
                className="travel-book-progress"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={book.chapters.length}
                aria-valuenow={chapterIndex + 1}
                aria-label="Avanzamento nel libro"
              >
                <i style={{ width: `${progress}%` }} />
              </div>
            </div>
            <button
              type="button"
              disabled={!hasNextChapter}
              onClick={() => goToChapter(chapterIndex + 1)}
              aria-label="Capitolo successivo"
            >
              <span>Successivo</span> →
            </button>
          </nav>

          <nav className="travel-book-chapter-strip" aria-label="Indice dei capitoli">
            {book.chapters.map((item, index) => (
              <button
                type="button"
                key={item.dayId}
                className={index === chapterIndex ? 'is-active' : ''}
                aria-current={index === chapterIndex ? 'page' : undefined}
                onClick={() => goToChapter(index)}
              >
                <span>{index + 1}</span>
                {item.title ?? `Giorno ${item.sequence}`}
              </button>
            ))}
          </nav>
        </div>
      ) : null}
    </article>
  )
}
