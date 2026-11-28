const { test, expect } = require('@playwright/test')

const EXPECTED_TAGLINE = 'Viaggia con noi, viaggia, con i topi'
const SAMPLE_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

/** Attaches listeners that fail the test on any uncaught page or console error. */
function trackRuntimeErrors(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`)
  })
  return {
    assertClean() {
      expect(errors, `Unexpected runtime errors:\n${errors.join('\n')}`).toEqual([])
    },
  }
}

/** Verifies the page fits strictly inside the iPhone 16 viewport (393px) with no horizontal overflow. */
async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    metrics.scrollWidth,
    `Horizontal overflow on ${label}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth)
}

/** Verifies two sibling boxes do not overlap vertically when stacked in a column. */
async function assertNoSiblingOverlap(locator, label) {
  const count = await locator.count()
  for (let index = 0; index < count; index += 1) {
    const card = locator.nth(index)
    const overlap = await card.evaluate((node) => {
      const children = [...node.children].filter((child) => {
        const style = window.getComputedStyle(child)
        return style.display !== 'none' && style.visibility !== 'hidden'
      })
      for (let i = 0; i < children.length - 1; i += 1) {
        const a = children[i].getBoundingClientRect()
        const b = children[i + 1].getBoundingClientRect()
        if (a.bottom > b.top + 1 && a.left < b.right && b.left < a.right) {
          return {
            first: children[i].className,
            second: children[i + 1].className,
            aBottom: Math.round(a.bottom),
            bTop: Math.round(b.top),
          }
        }
      }
      return null
    })
    expect(overlap, `Overlapping elements inside ${label} #${index + 1}: ${JSON.stringify(overlap)}`).toBeNull()
  }
}

async function createTripViaUi(page, { title, subtitle, status, startDate, endDate }) {
  await page.goto('./')
  await page.getByRole('link', { name: 'Nuovo viaggio' }).click()
  await expect(page.getByRole('heading', { name: 'Crea un viaggio' })).toBeVisible()
  await page.getByLabel(/Titolo/).fill(title)
  if (startDate) await page.getByLabel('Partenza').fill(startDate)
  if (endDate) await page.getByLabel('Ritorno').fill(endDate)
  if (subtitle || status) {
    await page.locator('details summary').first().click()
    if (subtitle) await page.getByLabel(/Sottotitolo/).fill(subtitle)
    if (status) await page.locator('select').first().selectOption(status)
  }
  await page.getByRole('button', { name: 'Crea viaggio' }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}

test('iPhone 16 UI audit: tagline, touch targets, input contrast and zero overflow across all main screens', async ({
  page,
}) => {
  const runtime = trackRuntimeErrors(page)

  // 1. Home + iOS PWA metadata + bottom tab-bar touch ergonomics
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Il nostro libro dei viaggi' })).toBeVisible()
  await expect(page.getByText(EXPECTED_TAGLINE)).toHaveCount(2)
  await expect(page.getByText('viaggio, con i topi', { exact: false })).toHaveCount(0)
  await assertNoHorizontalOverflow(page, 'Home')
  await assertNoSiblingOverlap(page.locator('.chapter-card-live'), 'Home .chapter-card-live')

  const pwaMeta = await page.evaluate(() => ({
    viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
    appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content') ?? '',
    appleIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') ?? '',
    themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? '',
  }))
  expect(pwaMeta.viewport).toContain('viewport-fit=cover')
  expect(pwaMeta.appleTitle).toBe('DTAgency')
  expect(pwaMeta.appleIcon).toContain('icon-180.png')
  expect(pwaMeta.themeColor).toBe('#17130f')

  const navItems = page.locator('nav[aria-label="Navigazione principale"] a')
  const navCount = await navItems.count()
  expect(navCount).toBe(3)
  for (let i = 0; i < navCount; i += 1) {
    const box = await navItems.nth(i).boundingBox()
    expect(box?.height ?? 0, `Bottom nav item #${i + 1} touch height should be >= 44px`).toBeGreaterThanOrEqual(44)
  }

  // 2. Places — input touch target >= 44px and dark theme styling
  await page.getByRole('link', { name: 'Luoghi', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Ristoranti e luoghi' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Places')
  const mapsInput = page.getByLabel('Link Google Maps')
  const mapsBox = await mapsInput.boundingBox()
  expect(
    mapsBox?.height ?? 0,
    'Places input height should be >= 44px for iPhone touch ergonomics',
  ).toBeGreaterThanOrEqual(44)

  // 3. Backup — readable dark-theme password inputs (not cream-on-white) & touch targets >= 44px
  await page.getByRole('link', { name: 'Backup', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Backup e ripristino' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Backup')
  const passwordInput = page.locator('.vault-card').first().getByLabel('Password del backup')
  const passwordBox = await passwordInput.boundingBox()
  expect(passwordBox?.height ?? 0, 'Backup input height should be >= 44px').toBeGreaterThanOrEqual(44)
  const inputBg = await passwordInput.evaluate((el) => window.getComputedStyle(el).backgroundColor)
  expect(inputBg, 'Backup input must not use stark white #fff background on dark theme').not.toBe('rgb(255, 255, 255)')

  // 4. Travelers & Archive
  await page.goto('./#/travelers')
  await expect(page.getByRole('heading', { name: 'Viaggiatori' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Travelers')

  await page.goto('./#/archive')
  await expect(page.getByRole('heading', { name: 'Archivio viaggi' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Archive')

  // 5. New Trip form
  await page.goto('./#/trips/new')
  await expect(page.getByRole('heading', { name: 'Crea un viaggio' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'New Trip')

  runtime.assertClean()
})

test('iPhone 16 3D bookshelf, Trip Detail layout and openable 3D Travel Book with polaroid lightbox', async ({
  page,
}) => {
  const runtime = trackRuntimeErrors(page)

  await createTripViaUi(page, {
    title: 'Islanda in Van',
    subtitle: 'Ring Road sotto il sole di mezzanotte',
    status: 'planned',
    startDate: '2027-07-04',
    endDate: '2027-07-12',
  })

  await createTripViaUi(page, {
    title: "Giappone d'Autunno",
    subtitle: 'Tra templi, treni e taccuini',
    status: 'ongoing',
    startDate: '2026-10-14',
    endDate: '2026-10-24',
  })

  // Trip Detail header on iPhone 16 should stack cleanly so the H1 gets full width.
  const headingBox = await page.getByRole('heading', { name: "Giappone d'Autunno" }).boundingBox()
  expect(headingBox?.width ?? 0, 'Trip Detail H1 should not be cramped into a narrow side column').toBeGreaterThan(260)
  await assertNoHorizontalOverflow(page, 'Trip Detail')

  // Add 2 days with journal text and 2 photos on Day 1.
  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByLabel('Titolo della giornata').fill('Arrivo a Kyoto')
  await page.getByLabel(/^Riepilogo/).fill('Shinkansen puntuale e prime lanterne a Gion.')
  await page.locator('.day-journal-details summary').click()
  await page.getByLabel(/^Il racconto/).fill('Siamo scesi dal treno con il profumo della pioggia e delle lanterne.')
  await page.getByRole('button', { name: 'Crea giornata' }).click()
  await expect(page.getByRole('heading', { name: "Giappone d'Autunno" })).toBeVisible()

  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByLabel(/^Data della giornata \*/).fill('2026-10-15')
  await page.getByLabel('Titolo della giornata').fill('Fushimi Inari')
  await page.getByRole('button', { name: 'Crea giornata' }).click()
  await expect(page.getByRole('heading', { name: "Giappone d'Autunno" })).toBeVisible()

  await page.getByRole('link', { name: 'Apri Arrivo a Kyoto' }).click()
  await expect(page.getByRole('heading', { name: 'Arrivo a Kyoto' })).toBeVisible()
  await page.getByLabel('+ Aggiungi ricordi').setInputFiles([
    { name: 'kyoto-1.png', mimeType: 'image/png', buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64') },
    { name: 'kyoto-2.png', mimeType: 'image/png', buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64') },
  ])
  await expect(page.getByText('kyoto-2.png')).toBeVisible()

  // Verify Home 3D bookshelf prioritizes ongoing trip first and has clean chapter cards below.
  await page.goto('./')
  await assertNoHorizontalOverflow(page, 'Home populated')
  await assertNoSiblingOverlap(page.locator('.chapter-card-live'), 'Home populated .chapter-card-live')

  const shelf = page.getByRole('region', { name: 'Libreria dei diari di viaggio' })
  await expect(shelf.locator('.bookshelf-dock strong')).toHaveText("Giappone d'Autunno")
  await shelf.getByRole('link', { name: 'Apri diario' }).click()

  // Closed 3D hardcover
  await expect(page.getByRole('heading', { name: "Giappone d'Autunno" })).toBeVisible()
  await expect(page.getByText('2 capitoli')).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Travel Book closed cover')

  // Open 3D book -> Chapter 1
  await page.getByRole('button', { name: 'Apri il libro →' }).click()
  await expect(page.getByText('Capitolo 1 di 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Arrivo a Kyoto' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'kyoto-1.png' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Travel Book open Ch 1')

  // Portrait mobile tabs: Ricordi -> Diario -> Tutto
  const tabs = page.getByRole('tablist', { name: 'Vista pagina su schermo stretto' })
  await tabs.getByRole('tab', { name: 'Ricordi (2)' }).click()
  await expect(page.getByRole('heading', { name: 'Arrivo a Kyoto' })).not.toBeVisible()
  await expect(page.getByRole('img', { name: 'kyoto-1.png' })).toBeVisible()

  // Polaroid full-screen lightbox & next photo
  await page.getByRole('button', { name: /kyoto-1\.png/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Foto del diario a schermo intero' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('1 di 2')).toBeVisible()
  await dialog.getByRole('button', { name: 'Foto successiva' }).click()
  await expect(dialog.getByText('2 di 2')).toBeVisible()
  await dialog.getByRole('button', { name: 'Chiudi foto' }).click()
  await expect(dialog).toHaveCount(0)

  await tabs.getByRole('tab', { name: 'Tutto' }).click()
  await expect(page.getByRole('heading', { name: 'Arrivo a Kyoto' })).toBeVisible()

  // Flip forward via bottom-right curled page corner -> Chapter 2
  await page.getByRole('button', { name: 'Volta alla pagina successiva' }).click()
  await expect(page.getByText('Capitolo 2 di 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fushimi Inari' })).toBeVisible()

  // Flip back & close cover
  await page.getByRole('button', { name: 'Capitolo precedente' }).click()
  await expect(page.getByText('Capitolo 1 di 2')).toBeVisible()
  await page.getByRole('button', { name: 'Chiudi copertina' }).click()
  await expect(page.getByRole('button', { name: 'Apri il libro →' })).toBeVisible()

  runtime.assertClean()
})

test('iPhone 16 Guided Day Planner: reservations, itinerary sync, expenses and reload persistence', async ({
  page,
}) => {
  const runtime = trackRuntimeErrors(page)

  await createTripViaUi(page, {
    title: 'Weekend a Roma',
    startDate: '2026-11-05',
    endDate: '2026-11-07',
  })

  await page.getByRole('link', { name: 'Nuova giornata' }).click()
  await page.getByRole('button', { name: /Visita città/ }).click()
  await page.getByLabel('Titolo della giornata').fill('Centro storico')
  await page.getByRole('button', { name: 'Crea e apri giornata' }).click()
  await expect(page.getByRole('heading', { name: 'Centro storico' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Guided Day Planner')

  // Save a reservation block and confirm it syncs into the day itinerary.
  const firstActivity = page.locator('.reservation-block-activity').first()
  await expect(firstActivity).toBeVisible()
  await firstActivity.getByLabel('Titolo *').fill('Visita Colosseo')
  await firstActivity.getByRole('button', { name: 'Crea prenotazione' }).click()
  await expect(firstActivity.getByRole('button', { name: 'Salva prenotazione' })).toBeVisible()
  await expect(page.locator('.day-itinerary').getByText('Visita Colosseo')).toBeVisible()

  // Add an expense block via the floating quick-add sheet.
  const quickAdd = page.locator('details.planner-quick-add')
  await quickAdd.locator('summary', { hasText: 'Aggiungi alla giornata' }).click()
  await quickAdd.locator('summary', { hasText: 'Altre opzioni' }).click()
  await quickAdd.getByRole('button', { name: /Spesa/ }).click()
  const expenseBlock = page.locator('.expense-block').last()
  await expect(expenseBlock).toBeVisible()
  await expenseBlock.getByLabel('Importo *').fill('48,50')
  await expenseBlock.getByLabel('Descrizione').fill('Pranzo Trastevere')
  await expenseBlock.getByRole('button', { name: 'Crea spesa' }).click()
  await expect(expenseBlock.getByRole('button', { name: 'Salva spesa' })).toBeVisible()

  // Reload and verify everything persisted cleanly on iPhone 16.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Centro storico' })).toBeVisible()
  await expect(page.locator('.day-itinerary').getByText('Visita Colosseo')).toBeVisible()
  await expect(page.locator('.expense-block').getByLabel('Descrizione')).toHaveValue('Pranzo Trastevere')
  await assertNoHorizontalOverflow(page, 'Guided Day Planner after reload')

  runtime.assertClean()
})

test('iPhone 16 Travelers encrypted documents vault, Archive, Delete and Vault Backup flow', async ({ page }) => {
  const runtime = trackRuntimeErrors(page)
  const docPassphrase = 'iphone16-secret-vault-2026'
  const backupPassphrase = 'iphone16-backup-vault-2026'

  // 1. Traveler + encrypted document lock/unlock boundary
  await page.goto('./#/travelers')
  await page.getByRole('link', { name: 'Nuovo profilo' }).click()
  await page.getByLabel('Nome *', { exact: true }).fill('Elena')
  await page.getByLabel('Cognome *', { exact: true }).fill('Rossi')
  await page.getByRole('button', { name: 'Crea profilo' }).click()
  await expect(page.locator('.traveler-card').filter({ hasText: 'Elena Rossi' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Travelers populated')

  await page
    .locator('.traveler-card')
    .filter({ hasText: 'Elena Rossi' })
    .getByRole('link', { name: 'Documenti' })
    .click()
  await expect(page.getByRole('heading', { name: 'Documenti di Elena Rossi' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Traveler Documents')

  const securityForm = page.locator('.traveler-vault-form')
  await securityForm.getByLabel('Passphrase locale').fill(docPassphrase)
  await securityForm.getByLabel('Ripeti passphrase').fill(docPassphrase)
  await securityForm.getByRole('button', { name: 'Configura e sblocca' }).click()
  await expect(page.getByText('Archivio cifrato configurato e sbloccato.')).toBeVisible()

  const docForm = page.locator('.traveler-document-form').first()
  await docForm.getByLabel('Numero documento').fill('IT9988776')
  await docForm.getByRole('button', { name: 'Salva documento cifrato' }).click()
  await expect(page.getByText('IT9988776', { exact: true })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sblocca i documenti' })).toBeVisible()
  await expect(page.getByText('IT9988776', { exact: true })).toHaveCount(0)

  // 2. Trip archive -> restore -> re-archive -> permanent delete
  await createTripViaUi(page, { title: 'Viaggio archiviabile', startDate: '2026-12-01', endDate: '2026-12-03' })
  await page.getByRole('button', { name: 'Archivia' }).click()
  await page.getByRole('button', { name: 'Archivia viaggio' }).click()
  await expect(page.getByRole('heading', { name: 'Archivio viaggi' })).toBeVisible()
  await assertNoHorizontalOverflow(page, 'Archive populated')

  const archiveCard = page.locator('.archive-card').filter({ hasText: 'Viaggio archiviabile' })
  await archiveCard.getByRole('button', { name: 'Ripristina', exact: true }).click()
  await expect(page.locator('.archive-card').filter({ hasText: 'Viaggio archiviabile' })).toHaveCount(0)

  await page.goto('./')
  await page.getByRole('link', { name: 'Viaggio archiviabile' }).first().click()
  await expect(page.getByRole('heading', { name: 'Viaggio archiviabile' })).toBeVisible()

  await page.getByRole('button', { name: 'Archivia' }).click()
  await page.getByRole('button', { name: 'Archivia viaggio' }).click()
  await expect(page.getByRole('heading', { name: 'Archivio viaggi' })).toBeVisible()
  const deleteCard = page.locator('.archive-card').filter({ hasText: 'Viaggio archiviabile' })
  await deleteCard.getByRole('button', { name: 'Elimina definitivamente' }).click()
  await deleteCard.getByRole('alertdialog').getByRole('button', { name: 'Elimina definitivamente' }).click()
  await expect(page.locator('.archive-card').filter({ hasText: 'Viaggio archiviabile' })).toHaveCount(0)

  // 3. Vault Backup export preparation + storage reclamation scan on iPhone 16
  await page.getByRole('link', { name: 'Backup', exact: true }).click()
  const protectCard = page.locator('.vault-card').first()
  await protectCard.getByLabel('Password del backup').fill(backupPassphrase)
  await protectCard.getByLabel('Ripeti la password').fill(backupPassphrase)
  await protectCard.getByRole('button', { name: 'Prepara backup' }).click()
  await expect(page.getByText('Backup cifrato pronto. Salvalo fuori da questo browser.')).toBeVisible({
    timeout: 120_000,
  })
  const downloadPromise = page.waitForEvent('download')
  await protectCard.getByRole('button', { name: 'Scarica file' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename().endsWith('.dtagency')).toBe(true)
  await assertNoHorizontalOverflow(page, 'Backup prepared')

  await page.getByRole('button', { name: 'Controlla spazio recuperabile' }).click()
  await expect(page.locator('.vault-storage-card .vault-result')).toBeVisible()

  runtime.assertClean()
})
