import { expect, type Page, test } from './base.ts'
import {
  activePlazas,
  CATEGORIA_EN_ZONA,
  dataset,
  elegirZona,
  esc,
  openApp,
  panel,
  placesInPlaza,
  plazaMarker,
  rutaZona,
  waitForMap,
  ZONA_B,
  ZONA_GRANDE,
} from './helpers.ts'

/**
 * Plazas representadas en pantalla: marcadores visibles dentro de la vista, ya lleven nombre, solo la
 * cifra o el punto al que se reducen cuando no cabe nada más.
 */
const representedPlazas = (page: Page) =>
  page.evaluate(() => {
    const inView = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
    }
    return [...document.querySelectorAll<HTMLElement>('button[data-mode]')].filter(
      (marker) => marker.dataset.mode !== 'hidden' && inView(marker),
    ).length
  })

/**
 * Promesa del mapa: si el punto de una plaza cae en la franja libre (entre la barra superior y el
 * panel), esa plaza tiene marcador (con nombre, con la cifra o reducida a un punto). Las que quedan
 * fuera de la franja (detrás del panel en pantallas muy bajas) se alcanzan por la lista o el selector.
 */
const plazasMissingInBand = (page: Page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('section[data-panel]')?.getBoundingClientRect()
    const topbar = document.querySelector('header')?.getBoundingClientRect()
    // El mapa reserva unos píxeles más que el borde visible del panel (el margen de la cámara), así que
    // la franja que se comprueba es algo menor que el hueco en pantalla.
    const MARGIN = 24
    const band = {
      top: (topbar ? topbar.bottom : 0) + MARGIN,
      bottom: (sheet ? sheet.top : innerHeight) - MARGIN,
    }
    return [...document.querySelectorAll<HTMLElement>('button[data-mode]')]
      .filter((marker) => {
        const anchor = marker.parentElement?.getBoundingClientRect()
        if (!anchor) return false
        const inBand = anchor.bottom >= band.top && anchor.bottom <= band.bottom
        return inBand && marker.dataset.mode === 'hidden'
      })
      .map((marker) => marker.getAttribute('aria-label'))
  })

/** Marcadores mostrados que quedan (en parte) bajo la hoja inferior, que solo existe en móvil. */
const coveredBySheet = (page: Page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('section[data-panel]')?.getBoundingClientRect()
    if (!sheet) return []
    return [...document.querySelectorAll<HTMLElement>('button[data-mode]')]
      .filter(
        (element) =>
          element.dataset.mode !== 'hidden' && element.getBoundingClientRect().bottom > sheet.top,
      )
      .map((element) => element.getAttribute('aria-label'))
  })

/**
 * Nº de zonas activas, de los datos. El selector ya no sirve para contarlas: ahora agrupa también
 * los puntos (parques, escuelas) y los comercios, y esos no llevan marcador de zona.
 */
const activePlazaCount = async (_page: Page) => activePlazas().length

/** Los grados de giro de un elemento, leídos de su matriz de transformación. */
const anguloDe = async (locator: import('@playwright/test').Locator): Promise<number> =>
  locator.evaluate((element) => {
    const matriz = new DOMMatrix(getComputedStyle(element).transform)
    return (Math.atan2(matriz.b, matriz.a) * 180) / Math.PI
  })

test.describe('Mapa @mapa', () => {
  test('con filtro, de lejos son pin las zonas con resultados y círculo las demás', async ({
    page,
  }) => {
    await openApp(page, { path: `categoria/${CATEGORIA_EN_ZONA.slug}` })
    await waitForMap(page)
    const zonas = 'button[data-mode]:not([data-mode="hidden"])'
    await expect(
      page.locator(`${zonas}[data-state="idle"]:not([data-lejos])`).first(),
    ).toBeVisible()
    await expect(page.locator(`${zonas}[data-state="dimmed"]`).first()).toBeAttached()
    await expect(page.locator(`${zonas}[data-state="dimmed"]:not([data-lejos])`)).toHaveCount(0)
    // Un punto sin resultados tampoco lleva globo: su "1" se leería como un resultado.
    const puntosSin = page.locator('a[data-modo][data-state="dimmed"]')
    await expect(puntosSin.first()).toBeAttached()
    await expect(puntosSin.locator('[class*="numero"]')).toHaveCount(0)
  })

  test('con filtro, de cerca una zona sin resultados es pin sin nombre', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'se acerca con la rueda')
    await openApp(page, { path: `categoria/${CATEGORIA_EN_ZONA.slug}` })
    await waitForMap(page)
    const zonas = 'button[data-mode]:not([data-mode="hidden"])'
    const etiqueta = await page
      .locator(`${zonas}[data-state="dimmed"]`)
      .first()
      .getAttribute('aria-label')
    const zona = page.locator(`button[data-mode][aria-label="${etiqueta}"]`)
    // La rueda acerca hacia el cursor; se vuelve a apuntar en cada paso para que la zona no se salga de la pantalla.
    // Seis pasos pasan de sobra el zoom de los nombres.
    for (let paso = 0; paso < 6; paso++) {
      const caja = await zona.boundingBox()
      if (!caja) throw new Error('la zona sin resultados dejó de dibujarse')
      await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2)
      await page.mouse.wheel(0, -300)
      await page.waitForTimeout(500)
    }
    // Con el cursor encima la zona estaría en "hover", no atenuada.
    await page.mouse.move(1, 1)
    await expect(zona).toHaveAttribute('data-state', 'dimmed')
    await expect(zona).toHaveAttribute('data-mode', 'compact')
    await expect(zona).not.toHaveAttribute('data-lejos')
    // Sin resultados no lleva globo: un "0" no dice nada.
    await expect(zona.locator('[class*="numero"]')).toHaveCount(0)
  })

  test('abre directamente en el mapa 3D con plazas y atribución', async ({ page }) => {
    await openApp(page)
    await expect(page).toHaveTitle(/Zibatá/)
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Visit Zibatá · La guía local',
      }),
    ).toBeAttached()
    const canvas = page.locator('canvas.maplibregl-canvas')
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveAttribute('aria-label', 'Mapa 3D interactivo de Zibatá')
    await waitForMap(page)
    // Qué zonas llevan marcador propio depende del tamaño de pantalla; alguna siempre lo tiene.
    await expect(page.getByRole('button', { name: /^.+, \d+ lugar(es)?$/ }).first()).toBeVisible()
    await expect((await plazaMarker(page, ZONA_GRANDE.name)).first()).toHaveAccessibleName(
      `${ZONA_GRANDE.name}, plaza, ${placesInPlaza(ZONA_GRANDE.name)} lugares`,
    )
    await expect(
      page.locator('.maplibregl-ctrl-attrib a', { hasText: 'OpenStreetMap' }),
    ).toBeAttached()
    await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toHaveText(
      '© OpenStreetMap, Overture Maps, ESA, Copernicus, DLR, Airbus, Mapterhorn & Google.',
    )
  })

  test('muestra el tutorial en la primera visita, se puede recorrer y no se repite en la sesión', async ({
    page,
  }) => {
    await openApp(page, { onboarding: true })
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '¿Cómo me muevo por el mapa?' })).toBeVisible()
    // Saltar sigue a la vista en los seis pasos, no solo en el primero.
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Cómo busco y filtro?' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Qué encuentro en la ficha?' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Qué pasa con lo que marco?' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Qué es Tu Zibatá?' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Cómo sugiero un cambio?' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Saltar' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Empezar a explorar' }).click()
    await expect(dialog).toBeHidden()

    await page.reload()
    await waitForMap(page)
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('el tutorial se puede saltar desde cualquier paso', async ({ page }) => {
    await openApp(page, { onboarding: true })
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Siguiente' }).click()
    await expect(dialog.getByRole('heading', { name: '¿Cómo busco y filtro?' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Saltar' }).click()
    await expect(dialog).toBeHidden()
  })

  test('los controles del mapa orientan y restauran la vista', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    // La vista 3D es la única: ya no hay botón para pasar a cenital.
    await expect(
      page.getByRole('button', { name: 'Cambiar entre vista 3D y vista cenital' }),
    ).toHaveCount(0)
    /*
     * Pulsar la brújula gira un octavo de vuelta, y eso es lo que se comprueba: que el dibujo, que
     * sigue al rumbo del mapa, se mueve exactamente 45 grados. Antes enderezaba al norte, y la
     * prueba de entonces solo miraba que el botón se pudiera pulsar: por eso no vio que una vez en
     * el norte dejaba de hacer nada.
     */
    const brujula = page.getByRole('button', { name: /^Girar el mapa/ })
    const dibujo = brujula.locator('svg')

    // La primera cuadra: la vista arranca a -10 grados, así que el primer salto lleva al 0 y es
    // más corto que un octavo. Lo que se fija es que acabe en un múltiplo de 45.
    await brujula.click()
    await expect.poll(async () => Math.abs(Math.round(await anguloDe(dibujo)) % 45)).toBe(0)

    /*
     * Y desde un múltiplo, cada pulsación mueve exactamente un octavo de vuelta. Se mide el valor
     * absoluto porque el dibujo gira al revés que el mapa: la aguja apunta al norte mientras el
     * terreno gira debajo, así que un rumbo que sube 45 se ve como un icono que baja 45.
     */
    const cuadrada = await anguloDe(dibujo)
    await brujula.click()
    await expect
      .poll(async () => {
        const vuelta = (((await anguloDe(dibujo)) - cuadrada + 540) % 360) - 180
        return Math.abs(Math.round(vuelta))
      })
      .toBe(45)

    await page.getByRole('button', { name: 'Volver a la vista de Zibatá' }).click()
    await expect(
      page.getByRole('button', { name: new RegExp(`^${esc(ZONA_GRANDE.name)}`) }),
    ).toBeVisible()
  })

  test('la vista inicial representa todas las plazas activas y la atribución es visible', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    await expect.poll(() => plazasMissingInBand(page)).toEqual([])
    await expect.poll(() => representedPlazas(page)).toBe(await activePlazaCount(page))
    // La zona con más locales nunca debe desaparecer del mapa.
    await expect(
      page.getByRole('button', { name: new RegExp(`^${esc(ZONA_GRANDE.name)}`) }),
    ).toBeVisible()
    const attribution = page.locator('.maplibregl-ctrl-attrib')
    await expect(attribution).toBeInViewport()
    // La atribución de OpenStreetMap no puede quedar debajo de la hoja inferior (solo existe en móvil).
    const sheet = page.locator('section[data-panel]')
    if ((await sheet.count()) > 0) {
      const sheetBox = await sheet.boundingBox()
      const box = await attribution.boundingBox()
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(sheetBox?.y ?? 0)
    }
  })

  test('con movimiento reducido cada plaza conserva su marcador en escritorio', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Colocación con el espacio de escritorio')
    // Sin animaciones de cámara no hay pasadas extra: la colocación debe usar el ancho real de las etiquetas.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page)
    await waitForMap(page)
    const total = await activePlazaCount(page)
    // Ninguna plaza se queda sin marcador…
    await expect
      .poll(() => page.locator('button[data-mode]:not([data-mode="hidden"])').count())
      .toBe(total)
    // …y solo la que comparte esquina con otra (dos zonas pueden estar a unos 200 m) se reduce a
    // un punto: el resto conserva su pin. Los círculos de la vista lejana (fuera del presupuesto de pines) no cuentan:
    // son otra cosa, un lugar que se ve como círculo a propósito.
    await expect
      .poll(() => page.locator('button[data-mode="dot"]:not([data-lejos])').count())
      .toBeLessThanOrEqual(1)
  })

  test('una plaza sin sitio para su etiqueta sigue en el mapa como punto pulsable', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    await page.waitForTimeout(1200)
    const dots = page.locator('button[data-mode="dot"]')
    test.skip((await dots.count()) === 0, 'En esta pantalla todas las plazas muestran su etiqueta')
    const dot = dots.first()
    const name = ((await dot.getAttribute('aria-label')) ?? '').replace(
      /^(.*), [^,]+, [^,]+$/,
      '$1',
    )
    await expect(dot).toBeVisible()
    await dot.click()
    await expect(panel(page).getByRole('heading', { level: 2, name })).toBeVisible()
  })

  test('"Volver a la vista de Zibatá" funciona también con una plaza abierta', async ({ page }) => {
    // Sin animaciones, la cámara salta a su destino y la medición es determinista.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page, { path: rutaZona(ZONA_B) })
    await waitForMap(page)
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
    // Lo que separa en pantalla a la zona abierta de cada pin que se ve. Un pin oculto no está en el documento, así que se
    // comparan las parejas presentes antes y después: al volver a la vista general quedan más juntas.
    const distancias = () =>
      page.evaluate((nombre) => {
        const centro = (e: Element) => {
          const caja = e.getBoundingClientRect()
          return { x: caja.left + caja.width / 2, y: caja.bottom }
        }
        const pines = [
          ...document.querySelectorAll<HTMLElement>('button[data-mode], a[data-modo]'),
        ].filter((e) => !['hidden', 'oculto'].includes(e.dataset.mode ?? e.dataset.modo ?? ''))
        const zona = pines.find((e) => e.getAttribute('aria-label')?.startsWith(`${nombre}, `))
        if (!zona) return {} as Record<string, number>
        const a = centro(zona)
        return Object.fromEntries(
          pines
            .filter((e) => e !== zona)
            .map((e) => {
              const b = centro(e)
              return [e.getAttribute('aria-label') ?? '', Math.hypot(a.x - b.x, a.y - b.y)]
            }),
        )
      }, ZONA_B.name)
    await page.waitForTimeout(1000)
    const antes = await distancias()
    await page.getByRole('button', { name: 'Volver a la vista de Zibatá' }).click()
    // La mediana, porque un pin con nombre a un lado u otro mueve su centro unos píxeles.
    await expect
      .poll(async () => {
        const razones = Object.entries(await distancias())
          .flatMap(([pin, d]) => (antes[pin] ? [d / antes[pin]] : []))
          .sort((x, y) => x - y)
        return razones[Math.floor(razones.length / 2)] ?? Number.POSITIVE_INFINITY
      })
      .toBeLessThan(0.6)
    // Con el panel abierto la franja de mapa es demasiado corta para etiquetar todas las plazas; lo que
    // se comprueba aquí es que la cámara vuelve a la vista general sin cerrar la plaza. La garantía de
    // que ninguna plaza desaparece se verifica en la vista inicial (arriba).
    await expect(
      page.getByRole('button', { name: new RegExp(`^${esc(ZONA_B.name)}`) }),
    ).toBeVisible()
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
  })

  test('seleccionar una plaza en el mapa abre su panel y actualiza la URL', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    const marker = await plazaMarker(page, ZONA_GRANDE.name)
    await marker.click()
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeVisible()
    await expect(
      region.getByText(`Zona · ${placesInPlaza(ZONA_GRANDE.name)} lugares`),
    ).toBeVisible()
    // El índice va repartido en grupos por horario, así que se cuentan las tarjetas y no los
    // elementos de una lista: lo que se fija es que estén todos los lugares de la zona.
    await expect(region.getByRole('link', { name: /^Ver detalles de/ })).toHaveCount(
      placesInPlaza(ZONA_GRANDE.name),
    )
    await expect(page).toHaveURL(new RegExp(`/es/${rutaZona(ZONA_GRANDE)}$`))
    await expect(marker).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('Comercios en el mapa @mapa', () => {
  test('con Bancos, cada banco de dentro de una zona tiene su pin y su zona no lo cuenta', async ({
    page,
  }) => {
    const giros = new Set(
      dataset.categories
        .find((categoria) => categoria.id === 'bancos-y-cajeros')
        ?.giros.map((giro) => giro.id),
    )
    const zonas = new Map(
      dataset.plazas.filter((plaza) => plaza.active && !plaza.tipo).map((p) => [p.id, p]),
    )
    const bancos = dataset.places.filter((l) => l.active && l.giros.some((g) => giros.has(g)))
    const conPin = bancos.filter((l) => l.location && zonas.has(l.plazaId))
    const sinSitio = new Set(bancos.filter((l) => !l.location).map((l) => l.plazaId))
    const primero = conPin.find((l) => !sinSitio.has(l.plazaId))
    if (!primero) throw new Error('ningún banco con ubicación dentro de una zona')
    const pinDe = (nombre: string) =>
      page.locator(`a[data-modo][aria-label^="Ver detalles de ${nombre}, "]`)
    const zonaDe = (id: string) =>
      page.locator(`button[data-mode][aria-label^="${zonas.get(id)?.name}, "]`)

    await openApp(page, { path: '?clase=banco' })
    await waitForMap(page)
    for (const banco of conPin) {
      await expect(pinDe(banco.name)).toHaveAttribute('data-state', 'idle')
      await expect(pinDe(banco.name)).not.toHaveAttribute('data-modo', 'oculto')
    }
    // La zona que solo tenía bancos con pin propio queda de fondo y sin número.
    await expect(zonaDe(primero.plazaId)).toHaveAttribute('data-state', 'dimmed')
    await expect(zonaDe(primero.plazaId).locator('[class*="numero"]')).toHaveCount(0)

    // Tocar el pin abre su ficha y lo deja elegido, sin elegir la zona.
    await pinDe(primero.name).press('Enter')
    await expect(page).toHaveURL(new RegExp(`/es/lugar/${primero.slug}`))
    await expect(pinDe(primero.name)).toHaveAttribute('data-state', 'selected')
    await expect(zonaDe(primero.plazaId)).not.toHaveAttribute('data-state', 'selected')
    // Sigue siendo de su zona: la ficha la nombra y su lista lo trae. Al volver, la zona queda elegida.
    const zona = zonas.get(primero.plazaId)
    if (!zona) throw new Error('banco sin zona')
    await expect(panel(page).getByText(zona.name).first()).toBeVisible()
    await openApp(page, { path: rutaZona(zona) })
    await waitForMap(page)
    await expect(zonaDe(zona.id)).toHaveAttribute('data-state', 'selected')
    await panel(page)
      .getByRole('link', { name: new RegExp(esc(primero.name)) })
      .or(panel(page).getByRole('button', { name: new RegExp(esc(primero.name)) }))
      .first()
      .click()
    await expect(pinDe(primero.name)).toHaveAttribute('data-state', 'selected')
    await panel(page).getByRole('button', { name: 'Regresar' }).click()
    await expect(zonaDe(zona.id)).toHaveAttribute('data-state', 'selected')
  })

  test('sin filtro, de cerca se ve el pin de cada banco de dentro de una zona', async ({
    page,
  }) => {
    const dentro = dataset.places.flatMap((lugar) => {
      const zona = dataset.plazas.find((p) => p.id === lugar.plazaId && p.active && !p.tipo)
      return zona && lugar.active && lugar.location && lugar.giros.includes('banco')
        ? [{ lugar, zona }]
        : []
    })
    test.skip(dentro.length === 0, 'sin bancos dentro de una zona')
    await page.setViewportSize({ width: 375, height: 667 })
    for (const { lugar, zona } of dentro) {
      const pin = page.locator(`a[data-modo][aria-label^="Ver detalles de ${lugar.name}, "]`)
      const marcador = page.locator(`button[data-mode][aria-label^="${zona.name}, "]`)
      await openApp(page, { path: rutaZona(zona) })
      await waitForMap(page)
      // Cuando la cámara ya llegó: al cerrar la zona se queda donde estaba, ya sin nada elegido.
      await page.waitForTimeout(3000)
      await panel(page)
        .getByRole('button', { name: /^Cerrar/ })
        .first()
        .click()
      await expect(marcador).not.toHaveAttribute('data-state', 'selected')
      // Presente no basta: un pin tapado pasa a modo "oculto" un momento antes de salir del documento.
      await expect(pin).not.toHaveAttribute('data-modo', 'oculto')
    }
  })
})

test.describe('Móvil en horizontal', () => {
  test.use({ viewport: { width: 844, height: 390 } })

  test('el tutorial se puede recorrer y una plaza abierta deja el mapa visible', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Orientación horizontal de teléfono')
    // MapLibre avisa cuando un encuadre no cabe en el espacio libre (la cámara no se movería).
    const cameraWarnings: string[] = []
    page.on('console', (message) => {
      if (message.text().includes('cannot fit')) cameraWarnings.push(message.text())
    })
    await openApp(page, { onboarding: true })
    const dialog = page.getByRole('dialog')
    for (let paso = 1; paso < 6; paso++) {
      await dialog.getByRole('button', { name: 'Siguiente' }).click()
    }
    await dialog.getByRole('button', { name: 'Empezar a explorar' }).click()
    await expect(dialog).toBeHidden()

    await waitForMap(page)
    // En horizontal la franja de mapa mide poco más de 100 px: no caben diez marcadores, ni siquiera
    // reducidos a un punto. Lo que sí se exige aquí es que ninguno quede debajo de la hoja, que la plaza
    // con más lugares siga marcada y que el resto se alcance por el selector (se usa justo después).
    await expect.poll(() => coveredBySheet(page)).toEqual([])
    await expect(
      page.getByRole('button', { name: new RegExp(`^${esc(ZONA_GRANDE.name)}`) }),
    ).toBeVisible()
    await elegirZona(page, ZONA_GRANDE.name)
    await expect(
      panel(page).getByRole('heading', { level: 2, name: ZONA_GRANDE.name }),
    ).toBeVisible()
    const header = await page
      .locator('header', { has: page.getByRole('searchbox', { name: 'Buscar lugares' }) })
      .boundingBox()
    const sheet = await page.locator('section[data-panel]').boundingBox()
    // Queda una franja de mapa entre la barra superior y la hoja.
    expect((sheet?.y ?? 0) - ((header?.y ?? 0) + (header?.height ?? 0))).toBeGreaterThan(60)
    // La vista general también cabe en pantallas bajas (con y sin plaza abierta).
    await page.getByRole('button', { name: 'Volver a la vista de Zibatá' }).click()
    await page.waitForTimeout(1500)
    expect(cameraWarnings).toEqual([])
  })
})
