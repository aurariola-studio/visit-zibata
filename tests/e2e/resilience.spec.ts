import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from './base.ts'
import {
  elegirZona,
  esc,
  isMobile,
  LOCAL,
  openApp,
  panel,
  placesInPlaza,
  plazaMarker,
  TRES_LOCALES,
  waitForMap,
  ZONA_B,
  ZONA_C,
  ZONA_GRANDE,
} from './helpers.ts'

test.describe('Estados de error @mapa', () => {
  test('sin WebGL2 se explica el problema y la guía sigue funcionando con la lista', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      // Simula un navegador sin WebGL.
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === 'webgl2' || type === 'webgl') return null
        return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...args)
      } as typeof HTMLCanvasElement.prototype.getContext
    })
    await openApp(page)
    await expect(
      page.getByRole('alert').filter({ hasText: 'El mapa 3D no está disponible' }),
    ).toBeVisible()
    if (isMobile(page)) await page.getByRole('button', { name: 'Ver las zonas' }).click()
    await page
      .getByRole('link', {
        name: new RegExp(`^${esc(ZONA_GRANDE.name)}, ${placesInPlaza(ZONA_GRANDE.name)} lugares`),
      })
      .click()
    await expect(
      panel(page).getByRole('heading', { level: 2, name: ZONA_GRANDE.name }),
    ).toBeVisible()
  })

  test('si los datos no cargan se muestra un error claro con opción de reintentar', async ({
    page,
  }) => {
    await page.route(/\/assets\/places-[\w-]+\.js$/, (route) => route.abort())
    await openApp(page)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('No pudimos cargar los lugares')
    await expect(alert.getByRole('button', { name: 'Reintentar' })).toBeVisible()
  })

  test('si el trozo de la ficha no descarga, el panel avisa y el mapa sigue', async ({ page }) => {
    // El caso que dejaba la tarjeta en blanco: publicación nueva que retiró el trozo, o red caída.
    await page.route(/\/assets\/PlaceDetail-[\w-]+\.js$/, (route) => route.abort())
    // Por el ayudante, que antepone la base: en el despliegue de subdirectorio la ruta no empieza en `/`.
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    const aviso = panel(page).getByRole('alert')
    await expect(aviso).toContainText('No pudimos cargar los lugares')
    await expect(aviso.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
  })

  for (const publicada of [true, false]) {
    const caso = publicada
      ? 'hay otra versión, se recarga una vez'
      : 'es la misma versión, no se recarga'
    test(`si faltan los iconos de un sector y ${caso}`, async ({ page }) => {
      let cargas = 0
      page.on('request', (peticion) => {
        if (peticion.isNavigationRequest() && peticion.frame() === page.mainFrame()) cargas++
      })
      await page.route(/\/assets\/iconos-de-mascotas-[\w-]+\.js$/, (route) =>
        route.fulfill({ status: 404, body: 'Not found' }),
      )
      // Solo la primera comprobación ve otra versión: tras recargar, el documento ya coincide.
      let comprobaciones = 0
      await page.route(
        (url) => url.pathname.endsWith('/'),
        async (route) => {
          if (route.request().resourceType() !== 'fetch') return route.fallback()
          // Se decide antes de esperar: dos descargas que fallan seguidas comprueban a la vez.
          const primera = ++comprobaciones === 1
          const response = await route.fetch()
          const cambia = publicada && primera
          const body = await response.text()
          await route.fulfill({
            response,
            body: cambia ? body.replace(/assets\/index-[\w-]+\.js/g, 'assets/index-otra.js') : body,
          })
        },
      )
      await openApp(page)
      await page
        .getByRole('list', { name: 'Sectores' })
        .getByRole('link', { name: /^Mascotas/ })
        .click()
      await expect.poll(() => comprobaciones).toBeGreaterThan(0)
      await expect.poll(() => cargas).toBe(publicada ? 2 : 1)
      await page.waitForTimeout(1500)
      expect(cargas).toBe(publicada ? 2 : 1)
      await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
      // La página recargada vuelve a comprobar la versión, y esa respuesta puede seguir en camino al terminar.
      await page.unrouteAll({ behavior: 'ignoreErrors' })
    })
  }

  const PIEZAS_QUE_FALTAN = [
    {
      pieza: 'la ficha',
      trozo: /\/assets\/PlaceDetail-[\w-]+\.js$/,
      path: `lugar/${LOCAL.slug}`,
      aviso: 'No pudimos cargar los lugares',
    },
    {
      pieza: 'el mapa',
      trozo: /\/assets\/MapView-[\w-]+\.js$/,
      path: '',
      aviso: 'El mapa 3D no está disponible',
    },
  ]

  for (const { pieza, trozo, path, aviso } of PIEZAS_QUE_FALTAN) {
    for (const publicada of [true, false]) {
      const caso = publicada
        ? 'hay otra versión, se recarga una vez'
        : 'es la misma versión, avisa sin recargar'
      test(`si falta el trozo de ${pieza} y ${caso}`, async ({ page, baseURL }) => {
        // Una pestaña abierta durante una publicación: el archivo con el nombre viejo ya no está.
        const publicado = await (await page.request.get(baseURL ?? '/')).text()
        let cargas = 0
        page.on('request', (peticion) => {
          if (peticion.isNavigationRequest() && peticion.frame() === page.mainFrame()) cargas++
        })
        await page.route(trozo, (route) => route.fulfill({ status: 404, body: 'Not found' }))
        // Solo la primera comprobación ve otra versión: tras recargar, el documento ya coincide. Se contesta con
        // el texto ya leído, sin volver a la red, para que la recarga no deje una respuesta a medias.
        let comprobaciones = 0
        await page.route(
          (url) => url.pathname.endsWith('/'),
          async (route) => {
            if (route.request().resourceType() !== 'fetch') return route.fallback()
            comprobaciones++
            const cambia = publicada && comprobaciones === 1
            await route.fulfill({
              contentType: 'text/html',
              body: cambia
                ? publicado.replace(/assets\/index-[\w-]+\.js/g, 'assets/index-otra.js')
                : publicado,
            })
          },
        )
        await openApp(page, { path })
        await expect.poll(() => comprobaciones).toBeGreaterThan(0)
        await expect.poll(() => cargas).toBe(publicada ? 2 : 1)
        await expect(page.getByRole('alert').filter({ hasText: aviso })).toBeVisible()
        await page.waitForTimeout(1500)
        expect(cargas).toBe(publicada ? 2 : 1)
      })
    }
  }

  test('un registro inválido se omite con aviso y el resto de la guía funciona', async ({
    page,
  }) => {
    const warnings: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'warning' && message.text().includes('[datos]')) {
        warnings.push(message.text())
      }
    })
    // Publicación defectuosa: un local con enlace peligroso y otro sin plaza existente.
    await page.route(/\/assets\/places-[\w-]+\.js$/, async (route) => {
      const response = await route.fetch()
      // El chunk es JavaScript minificado (claves sin comillas, cadenas con acentos graves).
      const body = (await response.text())
        .replace('links:{website:null', 'links:{website:`javascript:alert(1)`')
        .replace(`plazaId:\`${ZONA_GRANDE.id}\``, 'plazaId:`plaza-que-no-existe`')
      await route.fulfill({ response, body })
    })
    await openApp(page)
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
    await page
      .getByRole('button', { name: isMobile(page) ? 'Ver las zonas' : 'Explora Zibatá' })
      .click()
    // La plaza sigue abriéndose: solo faltan los registros defectuosos.
    await page.getByRole('link', { name: new RegExp(`^${esc(ZONA_B.name)}, \\d+ lugares`) }).click()
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
    expect(warnings.join(' ')).toMatch(/omitido|omitida/)
  })

  test('si el código del mapa no descarga, la guía no queda en blanco y sigue usable', async ({
    page,
  }) => {
    // Red caída o publicación nueva que retiró el chunk que pedía una página abierta.
    await page.route(/\/assets\/MapView-[\w-]+\.js$/, (route) => route.abort())
    await openApp(page)
    const alert = page.getByRole('alert').filter({ hasText: 'El mapa 3D no está disponible' })
    await expect(alert).toBeVisible()
    await expect(alert.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
    if (isMobile(page)) await page.getByRole('button', { name: 'Ver las zonas' }).click()
    await page
      .getByRole('link', {
        name: new RegExp(`^${esc(ZONA_GRANDE.name)}, ${placesInPlaza(ZONA_GRANDE.name)} lugares`),
      })
      .click()
    await expect(
      panel(page).getByRole('heading', { level: 2, name: ZONA_GRANDE.name }),
    ).toBeVisible()
  })

  test('si la cartografía base no carga, se informa y se recupera al reintentar', async ({
    page,
  }) => {
    // Se corta el TileJSON, no una tesela: es lo que MapLibre pide primero, y su fallo es el único
    // que deja el mapa sin base. Una tesela suelta que falle no debe disparar este aviso.
    let available = false
    await page.route(/map\/tiles\.json/, (route) =>
      available ? route.continue() : route.fulfill({ status: 404, body: 'Not found' }),
    )
    await openApp(page)
    const alert = page.getByRole('alert').filter({ hasText: 'El mapa 3D no está disponible' })
    await expect(alert).toBeVisible()
    available = true
    await alert.getByRole('button', { name: 'Reintentar' }).click()
    await waitForMap(page)
    await expect(alert).toBeHidden()
  })

  /*
   * Lo que hace un navegador con una pestaña en segundo plano: le quita al mapa la memoria gráfica y se la
   * devuelve al volver. Entonces MapLibre pide la base otra vez, y en ese instante la red puede no estar.
   */
  const dormirElMapa = (page: Page) =>
    page.evaluate(async () => {
      const lienzo = document.querySelector<HTMLCanvasElement>('canvas.maplibregl-canvas')
      const contexto = lienzo?.getContext('webgl2')?.getExtension('WEBGL_lose_context')
      contexto?.loseContext()
      await new Promise((resolve) => setTimeout(resolve, 500))
      contexto?.restoreContext()
    })

  /** Dónde cae en pantalla cada zona a la vista, ya con la cámara quieta: dos lecturas seguidas iguales. */
  const zonasQuietas = async (page: Page) => {
    let anterior = ''
    await expect
      .poll(
        async () => {
          // Dos lecturas iguales solo valen si entre ellas se pintó: en un runner lento puede pasar más de un
          // segundo sin fotogramas y la cámara parece quieta antes de moverse o a media animación.
          await page.evaluate(
            () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))),
          )
          const ahora = await page.evaluate(() =>
            JSON.stringify(
              [...document.querySelectorAll('button[data-mode]:not([data-mode="hidden"])')].map(
                (boton) => {
                  const marco = boton.closest('.maplibregl-marker')?.getBoundingClientRect()
                  return [
                    boton.getAttribute('aria-label'),
                    Math.round((marco?.x ?? 0) + (marco?.width ?? 0) / 2),
                    Math.round(marco?.bottom ?? 0),
                  ]
                },
              ),
            ),
          )
          const igual = ahora !== '[]' && ahora === anterior
          anterior = ahora
          return igual
        },
        { intervals: [1_000], timeout: 30_000 },
      )
      .toBe(true)
    const zonas = JSON.parse(anterior) as [string, number, number][]
    return new Map(zonas.map(([nombre, x, y]) => [nombre, { x, y }]))
  }

  test('si al volver a la pestaña la base falla una vez, el mapa se recarga solo y donde estaba', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const inicial = await zonasQuietas(page)
    // Una vista distinta de la inicial, para ver que se conserva.
    await page.locator('canvas.maplibregl-canvas').press('Equal')
    const antes = await zonasQuietas(page)
    // La zona que más se movió de las que siguen a la vista.
    const movidas = [...antes].flatMap(([nombre, punto]) => {
      const previo = inicial.get(nombre)
      return previo
        ? [{ nombre, punto, d: Math.hypot(punto.x - previo.x, punto.y - previo.y) }]
        : []
    })
    const [testigo] = movidas.sort((a, b) => b.d - a.d)
    if (!testigo) throw new Error('ninguna zona sigue a la vista tras acercar')
    expect(testigo.d).toBeGreaterThan(20)

    let fallos = 1
    await page.route(/map\/tiles\.json/, (route) =>
      fallos-- > 0 ? route.abort() : route.continue(),
    )
    await dormirElMapa(page)
    await expect.poll(() => fallos, { timeout: 30_000 }).toBeLessThan(0)
    await waitForMap(page)
    await expect(page.getByText('El mapa 3D no está disponible')).toHaveCount(0)
    const ahora = (await zonasQuietas(page)).get(testigo.nombre)
    if (!ahora) throw new Error(`${testigo.nombre} no está tras recargar el mapa`)
    expect(Math.hypot(ahora.x - testigo.punto.x, ahora.y - testigo.punto.y)).toBeLessThan(6)
  })
  test('si la red tarda en despertar al abrir, el mapa se reintenta solo y no llega a avisar', async ({
    page,
  }) => {
    // Lo que pasa cuando el teléfono descartó la pestaña y la abre de nuevo antes de tener red.
    let fallos = 2
    await page.route(/map\/tiles\.json/, (route) =>
      fallos-- > 0 ? route.abort() : route.continue(),
    )
    await openApp(page)
    await waitForMap(page)
    await expect(page.getByText('El mapa 3D no está disponible')).toHaveCount(0)
  })

  test('con el aviso a la vista, el mapa sigue intentando sin que nadie toque nada', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    let conRed = false
    await page.route(/map\/tiles\.json/, (route) => (conRed ? route.continue() : route.abort()))
    await dormirElMapa(page)
    const alert = page.getByRole('alert').filter({ hasText: 'El mapa 3D no está disponible' })
    await expect(alert).toBeVisible({ timeout: 40_000 })
    // La red vuelve sin que la pestaña se entere: ni cambia de visibilidad ni llega "online".
    conRed = true
    await expect(alert).toBeHidden({ timeout: 45_000 })
    await waitForMap(page)
  })

  test('con el aviso puesto, recuperar la red recarga el mapa sin tocar nada', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    let conRed = false
    await page.route(/map\/tiles\.json/, (route) => (conRed ? route.continue() : route.abort()))
    await dormirElMapa(page)
    const alert = page.getByRole('alert').filter({ hasText: 'El mapa 3D no está disponible' })
    await expect(alert).toBeVisible({ timeout: 40_000 })
    conRed = true
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await waitForMap(page)
    await expect(alert).toBeHidden()
  })
})

test.describe('Accesibilidad', () => {
  test('sin violaciones graves o críticas en inicio, plaza y ficha', async ({ page }) => {
    // Sin animaciones de entrada: axe mide los colores finales, no fotogramas semitransparentes.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page)
    await waitForMap(page)
    const scan = async () => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        // El lienzo WebGL no es contenido textual; su alternativa son los marcadores (sí se analizan) y la lista.
        .exclude('canvas.maplibregl-canvas')
        .analyze()
      return results.violations
        .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
        .map((violation) => ({
          id: violation.id,
          targets: violation.nodes.map((node) => node.target.join(' ')),
        }))
    }
    expect(await scan()).toEqual([])

    await elegirZona(page, ZONA_C.name)
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_C.name })).toBeVisible()
    expect(await scan()).toEqual([])

    await panel(page)
      .getByRole('link', { name: `Ver detalles de ${TRES_LOCALES[2].name}` })
      .click()
    await expect(
      panel(page).getByRole('heading', { level: 2, name: TRES_LOCALES[2].name }),
    ).toBeVisible()
    expect(await scan()).toEqual([])
  })

  test('al cerrar el panel con teclado el foco vuelve al marcador que lo abrió', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const marker = await plazaMarker(page, ZONA_GRANDE.name)
    await marker.focus()
    await page.keyboard.press('Enter')
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeFocused()
    await region.getByRole('button', { name: 'Cerrar panel' }).focus()
    await page.keyboard.press('Enter')
    await expect(marker).toBeFocused()
  })

  test('respeta "reducir movimiento"', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page)
    await waitForMap(page)
    await (await plazaMarker(page, ZONA_GRANDE.name)).click()
    await expect(
      panel(page).getByRole('heading', { level: 2, name: ZONA_GRANDE.name }),
    ).toBeVisible()
    const duration = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--duration-slow'),
    )
    expect(duration.trim()).toMatch(/^0m?s$/)
  })
})

test.describe('Sin conexión', () => {
  test('avisa al perder la conexión, la guía cargada sigue usable y el aviso desaparece al volver', async ({
    page,
    context,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const notice = page.getByRole('main').getByText(/^Sin conexión a internet/)
    await expect(notice).toBeHidden()
    await context.setOffline(true)
    await expect(notice).toBeVisible()
    await expect(page.locator('[aria-live="polite"]:not([data-abierto])')).toHaveText(
      /^Sin conexión a internet/,
    )
    // Los datos ya descargados permiten seguir buscando.
    await page.getByRole('searchbox', { name: 'Buscar lugares' }).fill('pizza')
    await expect(
      panel(page)
        .getByRole('link', { name: /^Ver detalles de/ })
        .first(),
    ).toBeVisible()
    await context.setOffline(false)
    await expect(notice).toBeHidden()
  })
})
