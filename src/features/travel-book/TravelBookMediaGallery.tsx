import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { TravelBookMedia } from '../../application/travel-book/travel-book-application'
import { useApplicationServices } from '../../ui/application-context'

interface LoadedTravelBookMedia {
  media: TravelBookMedia
  url?: string
  error?: string
}

export interface TravelBookMediaGalleryProps {
  tripId: string
  dayId: string
  media: TravelBookMedia[]
}

const LIGHTBOX_SWIPE_PX = 44

export default function TravelBookMediaGallery({ tripId, dayId, media }: TravelBookMediaGalleryProps) {
  const { travelBook } = useApplicationServices('travelBook')
  const [items, setItems] = useState<LoadedTravelBookMedia[]>([])
  const [loading, setLoading] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const lightboxSwipeStartX = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const createdUrls: string[] = []
    setItems([])
    setLightboxIndex(null)
    if (media.length === 0) {
      setLoading(false)
      return () => undefined
    }

    setLoading(true)
    void Promise.all(
      media.map(async (item): Promise<LoadedTravelBookMedia | undefined> => {
        try {
          const file = await travelBook.readChapterMedia(tripId, dayId, item.id)
          const url = URL.createObjectURL(file)
          if (cancelled) {
            URL.revokeObjectURL(url)
            return undefined
          }
          createdUrls.push(url)
          return { media: item, url }
        } catch (cause) {
          if (cancelled) return undefined
          return { media: item, error: cause instanceof Error ? cause.message : 'Media non disponibile.' }
        }
      }),
    )
      .then((loaded) => {
        if (!cancelled) setItems(loaded.filter((item): item is LoadedTravelBookMedia => Boolean(item)))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      for (const url of createdUrls) URL.revokeObjectURL(url)
    }
  }, [dayId, media, travelBook, tripId])

  const imageItems = items.filter((entry): entry is LoadedTravelBookMedia & { url: string } =>
    Boolean(entry.url && entry.media.kind === 'image'),
  )

  const stepPhoto = (delta: number): void => {
    if (imageItems.length <= 1) return
    setLightboxIndex((current) => {
      if (current === null) return null
      return (current + delta + imageItems.length) % imageItems.length
    })
  }

  useEffect(() => {
    if (lightboxIndex === null) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setLightboxIndex(null)
        return
      }
      if (imageItems.length <= 1) return
      if (event.key === 'ArrowLeft') {
        setLightboxIndex((current) => (current === null ? null : current <= 0 ? imageItems.length - 1 : current - 1))
      }
      if (event.key === 'ArrowRight') {
        setLightboxIndex((current) => (current === null ? null : current >= imageItems.length - 1 ? 0 : current + 1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [imageItems.length, lightboxIndex])

  const onStagePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    lightboxSwipeStartX.current = event.clientX
  }

  const onStagePointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    const startX = lightboxSwipeStartX.current
    lightboxSwipeStartX.current = null
    if (startX === null) return
    const dx = event.clientX - startX
    if (dx <= -LIGHTBOX_SWIPE_PX) stepPhoto(1)
    else if (dx >= LIGHTBOX_SWIPE_PX) stepPhoto(-1)
  }

  if (media.length === 0) return null

  const activePhoto = lightboxIndex !== null ? imageItems[lightboxIndex] : undefined

  return (
    <section className="travel-book-media" aria-labelledby={`travel-book-media-${dayId}`}>
      <h3 id={`travel-book-media-${dayId}`}>Ricordi della giornata</h3>
      {loading && (
        <p className="travel-book-media-status" role="status">
          Carico foto e video…
        </p>
      )}
      <div className="travel-book-media-grid">
        {items.map(({ media: item, url, error }, index) => {
          const photoIndex =
            url && item.kind === 'image' ? imageItems.findIndex((candidate) => candidate.media.id === item.id) : -1
          const tiltClass = index % 2 === 0 ? 'travel-book-media-tilt-left' : 'travel-book-media-tilt-right'
          return (
            <figure className={`travel-book-media-item ${tiltClass}`} key={item.id}>
              <span className="travel-book-washi-tape" aria-hidden="true" />
              {url && item.kind === 'image' && (
                <button
                  type="button"
                  className="travel-book-polaroid-trigger"
                  onClick={() => setLightboxIndex(photoIndex)}
                  aria-label={`Apri foto a schermo intero: ${item.caption?.trim() || item.originalName || 'Foto del viaggio'}`}
                >
                  <img src={url} alt={item.caption?.trim() || item.originalName || 'Foto del viaggio'} loading="lazy" />
                </button>
              )}
              {url && item.kind === 'video' && (
                <video
                  src={url}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={item.caption?.trim() || item.originalName || 'Video del viaggio'}
                />
              )}
              {error && (
                <p className="travel-book-media-error" role="status">
                  Questo media non è disponibile: {error}
                </p>
              )}
              {item.caption && <figcaption>{item.caption}</figcaption>}
            </figure>
          )
        })}
      </div>

      {activePhoto && (
        <div
          className="travel-book-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Foto del diario a schermo intero"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setLightboxIndex(null)
          }}
        >
          <div className="travel-book-lightbox-panel">
            <header className="travel-book-lightbox-header">
              <span>
                {(lightboxIndex ?? 0) + 1} di {imageItems.length}
              </span>
              <button type="button" onClick={() => setLightboxIndex(null)} aria-label="Chiudi foto">
                Chiudi ×
              </button>
            </header>
            <div
              className="travel-book-lightbox-stage"
              onPointerDown={onStagePointerDown}
              onPointerUp={onStagePointerUp}
              onPointerCancel={() => {
                lightboxSwipeStartX.current = null
              }}
            >
              <img
                src={activePhoto.url}
                alt={activePhoto.media.caption?.trim() || activePhoto.media.originalName || 'Foto del viaggio'}
              />
              {imageItems.length > 1 && (
                <>
                  <button
                    type="button"
                    className="travel-book-lightbox-nav travel-book-lightbox-prev"
                    aria-label="Foto precedente"
                    onClick={() => stepPhoto(-1)}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="travel-book-lightbox-nav travel-book-lightbox-next"
                    aria-label="Foto successiva"
                    onClick={() => stepPhoto(1)}
                  >
                    ›
                  </button>
                </>
              )}
            </div>
            {activePhoto.media.caption && <p className="travel-book-lightbox-caption">{activePhoto.media.caption}</p>}
          </div>
        </div>
      )}
    </section>
  )
}
