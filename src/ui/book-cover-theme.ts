import type { Trip, TripStatus } from '../domain/entities'

export type BookCoverTone = 'leather' | 'moss' | 'navy'

export interface BookCoverTheme {
  tone: BookCoverTone
  statusLabel: string
  ribbonLabel: string
}

const SHELF_STATUS_PRIORITY: Record<TripStatus, number> = {
  ongoing: 0,
  planned: 1,
  completed: 2,
  archived: 3,
}

/** Places live trips first on the Home 3D bookshelf, then planned, then completed. */
export function orderBooksForShelf<T extends Pick<Trip, 'status' | 'startDate' | 'createdAt'>>(trips: T[]): T[] {
  return [...trips].sort((left, right) => {
    const statusDiff = SHELF_STATUS_PRIORITY[left.status] - SHELF_STATUS_PRIORITY[right.status]
    if (statusDiff !== 0) return statusDiff
    return (left.startDate ?? left.createdAt).localeCompare(right.startDate ?? right.createdAt)
  })
}

/**
 * Maps a trip status to a consistent physical cover finish shared between the
 * Home 3D bookshelf and the openable Travel Book cover.
 */
export function bookCoverThemeForStatus(status: TripStatus): BookCoverTheme {
  if (status === 'ongoing') {
    return {
      tone: 'leather',
      statusLabel: 'In corso',
      ribbonLabel: 'Capitolo aperto',
    }
  }
  if (status === 'completed') {
    return {
      tone: 'navy',
      statusLabel: 'Concluso',
      ribbonLabel: 'Memorie',
    }
  }
  return {
    tone: 'moss',
    statusLabel: status === 'archived' ? 'Archiviato' : 'Pianificato',
    ribbonLabel: 'Da scrivere',
  }
}

export function formatBookDateRange(startDate: string | undefined, endDate: string | undefined): string {
  const format = (value: string): string => {
    const [year, month, day] = value.split('-').map(Number)
    if (!year || !month || !day) return value
    return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(year, month - 1, day),
    )
  }

  if (startDate && endDate) return `${format(startDate)} — ${format(endDate)}`
  if (startDate) return `dal ${format(startDate)}`
  if (endDate) return `fino al ${format(endDate)}`
  return 'Date da definire'
}
