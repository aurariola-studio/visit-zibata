import { expect, test } from './base.ts'
import {
  categoriaDe,
  elegirZona,
  esc,
  isMobile,
  LOCAL,
  LOCAL_B,
  LOCAL_COMPLETO,
  LOCAL_DOS_GIROS,
  openApp,
  panel,
  placesInPlaza,
  rutaZona,
  waitForMap,
  waitForSheet,
  ZONA_B,
  ZONA_GRANDE,
} from './helpers.ts'

test.describe('Plazas y lugares', () => {
  test('abre el detalle de un lugar y el botón "Cómo llegar" lleva a Google Maps', async ({
    page,
    context,
  }) => {
    // Nunca se sale a internet en los tests: Google Maps se simula, también sus enlaces cortos (los
    // que aporta el propietario para los locales con ubicación propia verificada).
    await context.route(/^https:\/\/(www\.google\.com\/maps|maps\.app\.goo\.gl)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<title>Google Maps (simulado)</title>',
      }),
    )
    await openApp(page, { path: rutaZona(ZONA_B) })
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()

    await region.getByRole('link', { name: `Ver detalles de ${LOCAL_B.name}` }).click()
    await expect(region.getByRole('heading', { level: 2, name: LOCAL_B.name })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/es/lugar/${LOCAL_B.slug}$`))
    // El enlace de Facebook es el del dato; si el local no tiene, no se inventa uno.
    const facebook = region.getByRole('link', { name: /Facebook/ })
    if (LOCAL_B.links.facebook)
      await expect(facebook).toHaveAttribute('href', LOCAL_B.links.facebook)
    else await expect(facebook).toHaveCount(0)

    // Con enlace propio de Maps, la ruta lleva a la puerta del local (nunca a unas coordenadas que
    // Google rotularía con el negocio más cercano). `LOCAL_B` se elige con ese enlace.
    const directions = region.getByRole('link', { name: /Cómo llegar/ })
    await expect(directions).toHaveAttribute('href', LOCAL_B.googleMapsUri ?? '')
    await expect(directions).toHaveAttribute('target', '_blank')
    const popupPromise = page.waitForEvent('popup')
    await directions.click()
    const popup = await popupPromise
    // Abre Google Maps: la ruta a la plaza o el sitio exacto del local, según lo verificado.
    await expect(popup).toHaveURL(/^https:\/\/(www\.google\.com\/maps|maps\.app\.goo\.gl)/)
    await popup.close()

    await region.getByRole('button', { name: `Volver a ${ZONA_B.name}` }).click()
    await expect(region.getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
  })

  test('un enlace directo a un lugar abre su ficha', async ({ page }) => {
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    await expect(panel(page).getByRole('heading', { level: 2, name: LOCAL.name })).toBeVisible()
    await expect(panel(page).getByRole('article', { name: LOCAL.name })).toContainText(
      ZONA_GRANDE.name,
    )
  })

  test('la ficha servida lleva sus datos estructurados, sin horario ni medias', async ({
    page,
  }) => {
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    const bloque = page.locator('script[type="application/ld+json"]')
    await expect(bloque).toHaveCount(1)
    const [datos, miga] = JSON.parse((await bloque.textContent()) ?? '[]')
    expect(miga['@type']).toBe('BreadcrumbList')
    expect(miga.itemListElement.at(-1).name).toBe(LOCAL.name)

    expect(datos['@context']).toBe('https://schema.org')
    expect(datos['@type']).toBe('Restaurant')
    expect(datos.name).toBe(LOCAL.name)
    expect(datos.address.addressCountry).toBe('MX')
    // Lo que la guía no publica no se publica tampoco aquí: el horario se pudre y una media
    // inventada es justo lo que este proyecto no hace.
    expect(datos).not.toHaveProperty('openingHours')
    expect(datos).not.toHaveProperty('aggregateRating')
  })

  test('compartir un lugar copia siempre la misma URL, sin el filtro desde el que se comparte', async ({
    page,
  }) => {
    // Se entra con una categoría activa a propósito: la ruta de la vista la arrastra y la URL que
    // se comparte no debe llevarla, o el mismo lugar generaría una URL distinta por cada filtro.
    await openApp(page, { path: `lugar/${LOCAL.slug}?categoria=${categoriaDe(LOCAL).slug}` })
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: LOCAL.name })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`categoria=${categoriaDe(LOCAL).slug}`))

    const compartir = region.getByRole('button', { name: `Compartir ${LOCAL.name}` })
    await expect(compartir).toBeVisible()
    // La hoja del sistema abriría un diálogo nativo que Playwright no puede cerrar: se fuerza la
    // rama del portapapeles, que es la que se puede comprobar.
    await page.evaluate(() => {
      Reflect.deleteProperty(Navigator.prototype, 'share')
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (texto: string) => {
            ;(window as unknown as { copiado?: string }).copiado = texto
            return Promise.resolve()
          },
        },
      })
    })
    await compartir.click()

    /*
     * Se espera a lo copiado y no al acuse. El acuse vive 2,4 segundos y se borra solo, así que
     * afirmarlo desde aquí es una carrera contra un temporizador que a veces se pierde en un runner
     * cargado, por mucho que se mire primero. Lo copiado queda en `window` para siempre, que es lo
     * que esta prueba dice en su nombre que vino a comprobar. El acuse está cubierto donde se puede
     * comprobar sin reloj: ShareButton.test.tsx.
     */
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { copiado?: string }).copiado))
      .toMatch(new RegExp(`/lugar/${LOCAL.slug}$`))

    const copiado = await page.evaluate(() => (window as unknown as { copiado?: string }).copiado)
    expect(copiado).not.toContain('categoria')
    // Sin almohadilla: es la ruta que indexan los buscadores, no el formato antiguo.
    expect(copiado).not.toContain('#')
  })

  test('compartir cuenta el lugar en una frase: giros completos, con comas y "y", y el enlace detrás', async ({
    page,
  }) => {
    await openApp(page, { path: `lugar/${LOCAL_DOS_GIROS.slug}` })
    const region = panel(page)
    await expect(
      region.getByRole('heading', { level: 2, name: LOCAL_DOS_GIROS.name }),
    ).toBeVisible()

    // La hoja del sistema no se puede manejar desde la prueba: se intercepta lo que se le entrega.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (datos: unknown) => {
          ;(window as unknown as { compartido?: unknown }).compartido = datos
          return Promise.resolve()
        },
      })
    })
    await region.getByRole('button', { name: `Compartir ${LOCAL_DOS_GIROS.name}` }).click()

    await expect
      .poll(() =>
        page.evaluate(() => Boolean((window as unknown as { compartido?: unknown }).compartido)),
      )
      .toBe(true)
    const datos = await page.evaluate(
      () => (window as unknown as { compartido?: { text?: string; url?: string } }).compartido,
    )
    // Los dos giros van unidos con "y", no con puntos medios, y luego el enlace.
    expect(datos?.text).toMatch(
      new RegExp(`^${esc(LOCAL_DOS_GIROS.name)} · [^·]+ y [^·]+ · .+\\. Conoce más en$`),
    )
    expect(datos?.url).toMatch(new RegExp(`/es/lugar/${LOCAL_DOS_GIROS.slug}$`))
  })

  test('"atrás" en el navegador cierra la plaza seleccionada', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    await elegirZona(page, ZONA_B.name)
    await expect(page).toHaveURL(new RegExp(`/es/${rutaZona(ZONA_B)}$`))
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
    await page.goBack()
    await expect(page).not.toHaveURL(new RegExp(ZONA_B.slug))
    await expect(panel(page).getByRole('heading', { level: 2, name: ZONA_B.name })).toBeHidden()
  })

  test('se pueden guardar favoritos y filtrar por ellos', async ({ page }) => {
    await openApp(page, { path: rutaZona(ZONA_B) })
    const region = panel(page)
    await region.getByRole('button', { name: `Guardar en favoritos: ${LOCAL_B.name}` }).click()
    await expect(
      region.getByRole('button', { name: `Quitar de favoritos: ${LOCAL_B.name}` }),
    ).toHaveAttribute('aria-pressed', 'true')
    await region.getByRole('button', { name: 'Cerrar panel' }).click()
    await page.getByRole('switch', { name: /Favoritos/ }).click()
    await expect(region.getByRole('heading', { name: 'Resultados' })).toBeVisible()
    await expect(region.getByRole('link', { name: /^Ver detalles de/ })).toHaveCount(1)
    await page.reload()
    // La cuenta va en el nombre del control, no dentro de el.
    await expect(page.getByRole('switch', { name: 'Favoritos, 1' })).toBeVisible()
  })

  test('el calendario de visitas se queda dentro de una pantalla corta', async ({ page }) => {
    // Pantalla dividida: 720×420 deja el calendario sin sitio ni encima ni debajo del botón, y
    // 720×300 ni siquiera le da alto para caber entero.
    // Con la fecha fija en un lunes 30 que cae en la sexta semana, que es cuando se perdía la cabecera.
    await page.clock.setFixedTime(new Date('2026-11-30T18:00:00Z'))
    for (const alto of [420, 300]) {
      await page.setViewportSize({ width: 720, height: alto })
      await openApp(page, { path: `lugar/${LOCAL.slug}` })
      const boton = page.getByRole('button', { name: /^Registrar visita a / })
      await boton.scrollIntoViewIfNeeded()
      await boton.click()

      const calendario = page.locator('[class*="_calendario_"]')
      await expect(calendario).toBeVisible()
      const caja = await calendario.boundingBox()
      if (!caja) throw new Error('el calendario no tiene caja')
      expect(caja.y, `alto ${alto}`).toBeGreaterThanOrEqual(0)
      expect(caja.y + caja.height, `alto ${alto}`).toBeLessThanOrEqual(alto)

      // Y no basta con estar dentro: la cabecera del mes no puede quedar tapada por la hoja.
      const tapada = await page.evaluate(() => {
        const c = document.querySelector('[class*="_calendario_"]')
        const titulo = c?.querySelector('h3')
        if (!titulo) return true
        const r = titulo.getBoundingClientRect()
        const encima = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !encima || !titulo.contains(encima)
      })
      expect(tapada, `cabecera tapada a ${alto}`).toBe(false)
    }
  })

  test('en móvil la hoja inferior se expande y se reduce sin tapar todo el mapa', async ({
    page,
  }) => {
    test.skip(!isMobile(page), 'Solo aplica a la hoja inferior móvil')
    await openApp(page)
    await waitForMap(page)
    await page.getByRole('button', { name: 'Ver las zonas' }).click()
    const handle = page.getByRole('button', { name: 'Reducir panel' })
    await expect(handle).toHaveAttribute('aria-expanded', 'true')
    await waitForSheet(page)
    await expect(
      // El renglon del indice de zonas es un enlace: la zona tiene direccion propia.
      page.getByRole('link', {
        name: new RegExp(`^${esc(ZONA_GRANDE.name)}, ${placesInPlaza(ZONA_GRANDE.name)} lugares`),
      }),
    ).toBeVisible()
    const box = await panel(page).boundingBox()
    const viewport = page.viewportSize()
    expect(box && viewport ? box.height / viewport.height : 1).toBeLessThan(0.9)
    await handle.click()
    await waitForSheet(page)
    await expect(page.getByRole('button', { name: 'Ampliar panel' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  test('el ritmo vertical de la ficha mantiene sus pasos', async ({ page }) => {
    // Lo que se vigila no son los números, es la uniformidad: cada relación repite siempre el mismo
    // paso. Se rompe en cuanto alguien añade un bloque con margen propio, que es como se desordenó
    // antes. La escala está escrita en PlaceDetail.module.css.
    await openApp(page, { path: `lugar/${LOCAL_COMPLETO.slug}` })
    await waitForMap(page)
    const huecos = await page.evaluate(() => {
      const entre = (padre: Element | null) => {
        if (!padre) return []
        const hijos = [...padre.children].filter(
          (hijo) => !hijo.classList.contains('visually-hidden'),
        )
        return hijos.slice(1).map((hijo, i) => {
          const previo = hijos[i] as HTMLElement
          return Math.round(
            hijo.getBoundingClientRect().top - previo.getBoundingClientRect().bottom,
          )
        })
      }
      const ficha = document.querySelector('[class*="detail_"]')
      return {
        bloques: entre(ficha),
        cabecera: entre(document.querySelector('[class*="header_"]')),
        personal: entre(document.querySelector('[class*="personal_"]')),
      }
    })
    expect(huecos.bloques.length).toBeGreaterThan(2)
    // Todos los bloques van a 20 px; la descripción es la única excepción documentada (12 px),
    // justo después del bloque personal.
    expect(
      huecos.bloques.filter((gap) => gap !== 20),
      `bloques: ${huecos.bloques}`,
    ).toEqual([12])
    expect(huecos.bloques.indexOf(12)).toBe(3)
    // La cabecera usa el mismo paso que los bloques.
    expect(huecos.cabecera.length).toBeGreaterThan(0)
    expect(new Set(huecos.cabecera).size, `cabecera: ${huecos.cabecera}`).toBe(1)
    expect(huecos.cabecera[0]).toBe(20)
    // El bloque personal mantiene su paso interno de 12 px.
    expect(huecos.personal.length).toBeGreaterThan(0)
    expect(new Set(huecos.personal).size, `personal: ${huecos.personal}`).toBe(1)
    expect(huecos.personal[0]).toBe(12)
  })
})
