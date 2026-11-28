import assert from 'node:assert/strict'
import test from 'node:test'
import { bookCoverThemeForStatus, formatBookDateRange, orderBooksForShelf } from '../../src/ui/book-cover-theme.ts'

test('book cover themes map each trip status to a distinct physical cover finish', () => {
  assert.equal(bookCoverThemeForStatus('ongoing').tone, 'leather')
  assert.equal(bookCoverThemeForStatus('planned').tone, 'moss')
  assert.equal(bookCoverThemeForStatus('completed').tone, 'navy')
  assert.equal(bookCoverThemeForStatus('archived').statusLabel, 'Archiviato')
})

test('bookshelf ordering prioritizes ongoing trips ahead of planned and completed ones', () => {
  const ordered = orderBooksForShelf([
    { id: 'done', status: 'completed', startDate: '2026-01-01', createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'later', status: 'planned', startDate: '2026-09-10', createdAt: '2026-01-02T00:00:00.000Z' },
    { id: 'live', status: 'ongoing', startDate: '2026-06-01', createdAt: '2026-01-03T00:00:00.000Z' },
    { id: 'sooner', status: 'planned', startDate: '2026-07-01', createdAt: '2026-01-04T00:00:00.000Z' },
  ])
  assert.deepEqual(
    ordered.map((trip) => trip.id),
    ['live', 'sooner', 'later', 'done'],
  )
})

test('book date range formatter handles full, partial and missing ranges', () => {
  assert.match(formatBookDateRange('2026-09-10', '2026-09-12'), /10.+—.+12/)
  assert.match(formatBookDateRange('2026-09-10', undefined), /^dal /)
  assert.match(formatBookDateRange(undefined, '2026-09-12'), /^fino al /)
  assert.equal(formatBookDateRange(undefined, undefined), 'Date da definire')
})
