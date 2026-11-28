const { test, expect } = require('@playwright/test')

test('real app reads day media through the travel book and navigates chapters', async ({ page }) => {
  const tripTitle = 'Libro UI con ricordi'
  const firstDayTitle = 'Arrivo in città'
  const secondDayTitle = 'Passeggiata sul mare'
  const mediaName = 'ricordo-ui.png'

  await page.goto('/')
  await page.getByRole('link', { name: 'Nuovo viaggio' }).click()
  await page.getByLabel(/Titolo/).fill(tripTitle)
  await page.getByLabel('Partenza').fill('2026-09-10')
  await page.getByLabel('Ritorno').fill('2026-09-12')
  await page.getByRole('button', { name: 'Crea viaggio' }).click()
  await expect(page.getByRole('heading', { name: tripTitle })).toBeVisible()

  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByLabel('Titolo della giornata').fill(firstDayTitle)
  await page.getByRole('button', { name: 'Crea giornata' }).click()
  await expect(page.getByRole('heading', { name: tripTitle })).toBeVisible()

  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByLabel(/^Data della giornata \*/).fill('2026-09-11')
  await page.getByLabel('Titolo della giornata').fill(secondDayTitle)
  await page.getByRole('button', { name: 'Crea giornata' }).click()
  await expect(page.getByRole('heading', { name: tripTitle })).toBeVisible()

  await page.getByRole('link', { name: `Apri ${firstDayTitle}` }).click()
  await expect(page.getByRole('heading', { name: firstDayTitle })).toBeVisible()
  await page.getByLabel('+ Aggiungi ricordi').setInputFiles({
    name: mediaName,
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(page.getByText(new RegExp(mediaName))).toBeVisible()

  // Open the 3D travel book directly from the Home bookshelf dock.
  await page.goto('/')
  const shelf = page.getByRole('region', { name: 'Libreria dei diari di viaggio' })
  await expect(shelf.getByRole('button', { name: new RegExp(tripTitle) })).toBeVisible()
  await shelf.getByRole('link', { name: 'Apri diario' }).click()

  // The book starts closed on its 3D hardcover and opens into Chapter 1.
  await expect(page.getByRole('heading', { name: tripTitle })).toBeVisible()
  await expect(page.getByText('2 capitoli')).toBeVisible()
  await page.getByRole('button', { name: 'Apri il libro →' }).click()

  await expect(page.getByText('Capitolo 1 di 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: firstDayTitle })).toBeVisible()
  await expect(page.getByRole('img', { name: mediaName })).toBeVisible()

  // Tapping a polaroid photo opens the full-screen lightbox and closes cleanly.
  await page.getByRole('button', { name: new RegExp(mediaName) }).click()
  const lightbox = page.getByRole('dialog', { name: 'Foto del diario a schermo intero' })
  await expect(lightbox).toBeVisible()
  await lightbox.getByRole('button', { name: 'Chiudi foto' }).click()
  await expect(lightbox).toHaveCount(0)

  await page.getByRole('button', { name: 'Capitolo successivo' }).click()
  await expect(page.getByText('Capitolo 2 di 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: secondDayTitle })).toBeVisible()
  await expect(page.getByRole('img', { name: mediaName })).toHaveCount(0)

  await page.getByRole('button', { name: 'Capitolo precedente' }).click()
  await expect(page.getByText('Capitolo 1 di 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: firstDayTitle })).toBeVisible()
  await expect(page.getByRole('img', { name: mediaName })).toBeVisible()

  // Closing the cover returns to the closed 3D hardcover volume.
  await page.getByRole('button', { name: 'Chiudi copertina' }).click()
  await expect(page.getByRole('button', { name: 'Apri il libro →' })).toBeVisible()
})

test('3D travel book adapts cleanly to an iPhone portrait viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Nuovo viaggio' }).click()
  await page.getByLabel(/Titolo/).fill('Diario iPhone')
  await page.getByLabel('Partenza').fill('2026-10-01')
  await page.getByLabel('Ritorno').fill('2026-10-02')
  await page.getByRole('button', { name: 'Crea viaggio' }).click()
  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByLabel('Titolo della giornata').fill('Prima tappa')
  await page.getByRole('button', { name: 'Crea giornata' }).click()

  await page.getByRole('link', { name: 'Apri libro' }).click()
  await expect(page.getByRole('button', { name: 'Apri il libro →' })).toBeVisible()
  await page.getByRole('button', { name: 'Apri il libro →' }).click()
  await expect(page.getByRole('heading', { name: 'Prima tappa' })).toBeVisible()

  // Mobile portrait tabs allow focusing on memories or diary independently.
  const tabs = page.getByRole('tablist', { name: 'Vista pagina su schermo stretto' })
  await expect(tabs).toBeVisible()
  await tabs.getByRole('tab', { name: 'Ricordi' }).click()
  await expect(page.getByRole('heading', { name: 'Prima tappa' })).not.toBeVisible()
  await tabs.getByRole('tab', { name: 'Tutto' }).click()
  await expect(page.getByRole('heading', { name: 'Prima tappa' })).toBeVisible()

  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(hasHorizontalOverflow).toBe(false)
})
