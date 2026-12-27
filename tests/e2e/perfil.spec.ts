import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from './base.ts'
import { dataset, inactivePlazas, LOCAL, openApp, TRES_LOCALES, waitForMap } from './helpers.ts'

/** Solo las plazas y los parques dan sello: un centro médico o una escuela que aún no abre no sale en la hoja. */
const conSelloSinAbrir = () =>
  inactivePlazas().filter((plaza) => plaza.clase === 'plaza' || plaza.clase === 'parque')

/** Todas las zonas que dan sello: las plazas y los parques, abiertos o no, zonas o puntos. */
const todasLasZonas = () =>
  dataset.plazas.filter((zona) => zona.clase === 'plaza' || zona.clase === 'parque')

/** Lo que una persona lleva marcado en este dispositivo, escrito antes de que arranque la app. */
async function conMarcas(
  page: Page,
  idioma: 'es' | 'en' = 'es',
  locales: readonly { id: string }[] = TRES_LOCALES,
) {
  const [primero, segundo, tercero] = locales as unknown as [
    { id: string },
    { id: string },
    { id: string },
  ]
  const favoritos = [primero.id, segundo.id, tercero.id]
  // Los demás, visitados sin más: llenan Lugares y Gustos.
  const visitas = Object.fromEntries(
    locales.map((local, i) => [local.id, i === 0 ? ['2026-10-01', '2026-10-20'] : ['2026-10-11']]),
  )
  const calificaciones = { [primero.id]: 4.5, [tercero.id]: 4 }
  await page.addInitScript(
    ([favoritos, visitas, calificaciones]) => {
      window.localStorage.setItem('zibata:favoritos', JSON.stringify(favoritos))
      window.localStorage.setItem('zibata:visitas', JSON.stringify(visitas))
      window.localStorage.setItem('zibata:calificaciones', JSON.stringify(calificaciones))
    },
    [favoritos, visitas, calificaciones] as const,
  )
  await openApp(page, { path: idioma === 'en' ? 'en' : '' })
  await waitForMap(page)
}

const abrirHoja = async (page: Page, nombre = 'Tu Zibatá') => {
  await page.getByRole('button', { name: nombre, exact: true }).click()
  const hoja = page.getByRole('dialog', { name: nombre })
  await expect(hoja).toBeVisible()
  return hoja
}

/** Los locales de nombre más largo del catálogo: los que más cuesta mostrar enteros. */
const LOS_MAS_LARGOS = [...dataset.places]
  .filter((place) => place.active)
  .sort((a, b) => b.name.length - a.name.length)
  .slice(0, 12)

/** Los nombres de las pestañas, que solo la elegida lleva escritos: el de las demás está en su `aria-label`. */
const nombresDePestañas = (hoja: Locator) =>
  hoja.getByRole('tab').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))

/** El mínimo razonable, dos teléfonos, un teléfono grande, una tableta, un netbook, el escritorio y tres paisajes. */
const TAMANOS = [
  [320, 480],
  [320, 568],
  [360, 640],
  [360, 700],
  [375, 740],
  [390, 844],
  [430, 932],
  [600, 960],
  [768, 1024],
  [1024, 600],
  [1280, 900],
  [740, 360],
  [844, 390],
  [568, 320],
] as const

/**
 * Comprueba una hoja en una ventana: que ni el panel, ni el diálogo, ni la página se desplacen y que
 * la hoja quepa entera. Se usa con marcas y sin ellas, porque el estado vacío ocupa más alto.
 */
async function comprobarHoja(page: Page, width: number, height: number, nombre: string) {
  /*
   * Cambiar de hoja no es lo que se mide aquí (eso lo cubre la prueba de teclado): se pulsa desde el
   * DOM para que la matriz no dependa del tiempo de espera de Playwright en cada clic. Con doce
   * tamaños por cuatro hojas, en un runner cargado ese tiempo agotaba la prueba.
   */
  await page.evaluate((hoja) => {
    const tab = [...document.querySelectorAll('[role="tab"]')].find(
      (el) => el.getAttribute('aria-label') === hoja,
    )
    if (tab instanceof HTMLElement) tab.click()
  }, nombre)
  await page.waitForTimeout(60)
  const medidas = await page.evaluate(() => {
    const panel = document.querySelector('[role="tabpanel"]')
    const dialogo = panel?.closest('[role="dialog"]')
    if (!panel || !dialogo) return null
    const caja = dialogo.getBoundingClientRect()
    return {
      desbordaPanel: panel.scrollHeight - panel.clientHeight,
      desbordaHoja: dialogo.scrollHeight - dialogo.clientHeight,
      arriba: caja.top,
      abajo: caja.bottom - window.innerHeight,
      pagina: document.documentElement.scrollHeight - window.innerHeight,
    }
  })
  if (nombre === 'Podio') {
    /*
     * Cada tarjeta recorta lo que se sale (`overflow: hidden`), así que un ícono encima del nombre no
     * desborda nada y la medida de scroll no lo ve. Se mide el cruce de las cajas de lo que se pinta:
     * el texto con `Range`, porque la caja del nombre ocupa todo el ancho de la tarjeta.
     */
    const cruces = await page.evaluate(() => {
      const caja = (el: Element | null) => {
        if (!el) return null
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 ? r : null
      }
      const texto = (el: Element | null) => {
        if (!el || getComputedStyle(el).display === 'none') return []
        const rango = document.createRange()
        rango.selectNodeContents(el)
        return [...rango.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
      }
      const solapa = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
      const hallados: string[] = []
      for (const puesto of document.querySelectorAll('[data-puesto]')) {
        const pieza = (parte: string) => puesto.querySelector(`[class*="${parte}"]`)
        const icono = caja(pieza('puestoIcono'))
        const cifra = caja(pieza('puestoNumero'))
        const lineas = [...texto(pieza('puestoNombre')), ...texto(pieza('puestoMeta'))]
        const fuera = caja(puesto)
        if (!fuera) continue
        for (const [nombre, objeto] of [
          ['icono', icono],
          ['número', cifra],
        ] as const) {
          if (!objeto) continue
          if (lineas.some((linea) => solapa(objeto, linea)))
            hallados.push(`${nombre} sobre el texto`)
        }
        if (icono && cifra && solapa(icono, cifra)) hallados.push('icono sobre el número')
        if (
          lineas.some(
            (l) =>
              l.left < fuera.left - 1 || l.right > fuera.right + 1 || l.bottom > fuera.bottom + 1,
          )
        ) {
          hallados.push('texto fuera de la tarjeta')
        }
      }
      return hallados
    })
    expect(cruces, `${width}×${height} Podio: piezas encimadas`).toEqual([])
  }
  /*
   * Un nombre se parte entre palabras, no por dentro de una: "Origenatural" en dos renglones es un nombre
   * ilegible. Se mide cada palabra con `Range`; las de más de 11 letras ("Trompochtitlán") pueden
   * llevar un guion de corte, que sí es legible, y se dejan fuera.
   */
  const partidas = await page.evaluate(() => {
    const hallados: string[] = []
    const nombres = document.querySelectorAll(
      '[class*="puestoNombre"], [class*="gustoNombre"], [class*="lugarNombre"]',
    )
    for (const el of nombres) {
      const nodo = el.firstChild
      if (!nodo || nodo.nodeType !== Node.TEXT_NODE) continue
      const texto = nodo.textContent ?? ''
      for (const palabra of texto.matchAll(/\S+/g)) {
        if (palabra[0].length > 11) continue
        const rango = document.createRange()
        rango.setStart(nodo, palabra.index ?? 0)
        rango.setEnd(nodo, (palabra.index ?? 0) + palabra[0].length)
        const renglones = new Set([...rango.getClientRects()].map((r) => Math.round(r.top)))
        if (renglones.size > 1) hallados.push(`${texto}: "${palabra[0]}"`)
      }
    }
    return hallados
  })
  expect(partidas, `${width}×${height} ${nombre}: palabras partidas`).toEqual([])
  expect(medidas, `sin medidas en ${width}×${height} ${nombre}`).not.toBeNull()
  expect(medidas?.desbordaPanel, `${width}×${height} ${nombre}: contenido`).toBeLessThanOrEqual(1)
  expect(medidas?.desbordaHoja, `${width}×${height} ${nombre}: hoja`).toBeLessThanOrEqual(1)
  expect(medidas?.pagina, `${width}×${height} ${nombre}: página`).toBeLessThanOrEqual(1)
  expect(medidas?.arriba, `${width}×${height} ${nombre}: borde de arriba`).toBeGreaterThanOrEqual(0)
  expect(medidas?.abajo, `${width}×${height} ${nombre}: borde de abajo`).toBeLessThanOrEqual(1)
}

test.describe('Tu Zibatá', () => {
  test('cuenta el paso por las zonas y ordena tus tres y tus gustos con lo marcado', async ({
    page,
  }) => {
    await conMarcas(page)
    const hoja = await abrirHoja(page)

    // Las cuatro hojas son pestañas de verdad, y la que se abre es la primera. Solo la elegida
    // enseña su nombre: las demás son el ícono, con el nombre en `aria-label`.
    expect(await nombresDePestañas(hoja)).toEqual(['Sellos', 'Podio', 'Gustos', 'Lugares'])
    await expect(hoja.getByRole('tab', { name: 'Sellos' })).toHaveAttribute('aria-selected', 'true')

    // Zonas: todos los sellos, en blanco y gris los que no has visitado y a color los ganados.
    // Un bloque por tipo; las plazas, las que aún no abren incluidas, están en el de Plazas.
    const zonas = hoja.getByRole('list', { name: 'Plazas' })
    const estrenadas = new Set(TRES_LOCALES.map((place) => place.plazaId))
    const plazasConSello = todasLasZonas().filter((zona) => zona.clase === 'plaza')
    await expect(zonas.getByRole('listitem')).toHaveCount(plazasConSello.length)
    // Las próximas no llevan nombre: sello genérico que solo dice "Pronto".
    await expect(zonas.locator('[data-upcoming="true"]')).toHaveCount(conSelloSinAbrir().length)
    await expect(zonas.getByText('Pronto').first()).toBeVisible()
    await expect(zonas).not.toContainText(
      conSelloSinAbrir()[0]?.name.replace(/^Plaza\s+/, '') ?? '',
    )
    await expect(zonas.locator('[data-visited="true"]')).toHaveCount(estrenadas.size)
    const cuenta = hoja.getByText(new RegExp(`^${estrenadas.size} de [0-9]+$`))
    await expect(cuenta.first()).toBeVisible()

    // Podio: los tres que más marcaste, con lo que has hecho con ellos.
    await hoja.getByRole('tab', { name: 'Podio' }).click()
    const filas = hoja.getByRole('link', { name: /^Puesto \d[,.]/ })
    await expect(filas).toHaveCount(3)
    await expect(filas.first()).toHaveAttribute(
      'aria-label',
      `Puesto 1, favorito. Ver detalles de ${LOCAL.name}`,
    )
    // Sin visitas ni fechas: lo que se ve es tu nota y si te gusta.
    await expect(filas.first()).toContainText('4,5 ★')
    await expect(filas.first()).not.toContainText('visita')
    await expect(hoja.locator('ol > li').first()).toHaveAttribute('data-saved', 'true')

    // Gustos: los sectores que te gustan, con cuántos de tus favoritos o de 4 y 5 estrellas caen en cada uno.
    // Los tres locales son favoritos, así que las cifras suman tres; el resto de sectores es solo casilla apagada.
    await hoja.getByRole('tab', { name: 'Gustos' }).click()
    const cifras = await hoja
      .locator('[class*="gustoCifra"]')
      .evaluateAll((els) => els.map((el) => Number(el.textContent)))
    expect(cifras.length).toBeGreaterThan(0)
    expect(cifras.reduce((suma, n) => suma + n, 0)).toBe(3)

    // Lugares: lo visitado va relleno, agrupado por sector.
    await hoja.getByRole('tab', { name: 'Lugares' }).click()
    await expect(hoja.locator('[data-visitado="true"]')).toHaveCount(3)
    await expect(hoja.locator('[data-visitado="false"]')).toHaveCount(0)
  })

  test('ninguna de las cuatro hojas se desplaza ni se sale de la pantalla', async ({
    page,
  }, testInfo) => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(testInfo.project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
    // Doce tamaños por cuatro hojas: en un runner cargado, los 90 s de la suite se quedan cortos.
    test.setTimeout(180_000)
    /*
     * La hoja se abre una vez y lo que cambia es la ventana. Volver a cargar en cada tamaño costaba
     * cinco mapas más y no medía nada distinto: las reglas que deciden el alto son de la ventana, y
     * el navegador las vuelve a aplicar igual al redimensionar.
     */
    await page.setViewportSize({ width: 320, height: 568 })
    await conMarcas(page)
    await abrirHoja(page)

    // El mínimo razonable, dos teléfonos, un teléfono grande, una tableta, un netbook, el
    // escritorio y tres paisajes. Los que faltaban aquí fueron justo los que se desbordaban.
    for (const [width, height] of TAMANOS) {
      await page.setViewportSize({ width, height })
      for (const nombre of ['Sellos', 'Podio', 'Gustos', 'Lugares']) {
        await comprobarHoja(page, width, height, nombre)
      }
    }
  })

  test('con los locales de nombre más largo, ningún nombre se parte por dentro ni se cruza', async ({
    page,
  }, testInfo) => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(testInfo.project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 320, height: 568 })
    await conMarcas(page, 'es', LOS_MAS_LARGOS)
    await abrirHoja(page)
    for (const [width, height] of TAMANOS) {
      await page.setViewportSize({ width, height })
      for (const nombre of ['Podio', 'Gustos', 'Lugares']) {
        await comprobarHoja(page, width, height, nombre)
      }
    }
  })

  test('la palabra más larga cabe entera en los tres escalones, no solo en el del centro', async ({
    page,
  }, testInfo) => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(testInfo.project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
    test.setTimeout(240_000)
    /*
     * El 1 tiene la columna más ancha; el 2 y el 3, unos 80 a 100 px en un teléfono. Cada grupo rota por
     * los tres puestos para que cada local pase por las columnas angostas. Se miden las palabras, no los
     * nombres: lo que se parte por dentro es "Rehabilitación", no "Kinema Fisioterapia y Rehabilitación".
     */
    const palabras = (name: string) => name.split(/\s+/)
    const largaDe = (name: string) => Math.max(...palabras(name).map((p) => p.length))
    const vistas = new Set<string>()
    const porPalabra = [...dataset.places]
      .filter((place) => place.active)
      .sort((a, b) => largaDe(b.name) - largaDe(a.name))
      .filter((place) => {
        const mayor = [...palabras(place.name)].sort((a, b) => b.length - a.length)[0] ?? ''
        if (vistas.has(mayor)) return false
        vistas.add(mayor)
        return true
      })
      .slice(0, 6)
    for (const grupo of [porPalabra.slice(0, 3), porPalabra.slice(3, 6)]) {
      for (let giro = 0; giro < 3; giro += 1) {
        const rotado = [...grupo.slice(giro), ...grupo.slice(0, giro)]
        await page.setViewportSize({ width: 320, height: 568 })
        await conMarcas(page, 'es', rotado)
        await abrirHoja(page)
        await page.getByRole('tab', { name: 'Podio' }).click()
        for (const [width, height] of TAMANOS) {
          await page.setViewportSize({ width, height })
          const partidas = await page.evaluate((ancho) => {
            const hallados: string[] = []
            for (const el of document.querySelectorAll('[class*="puestoNombre"]')) {
              const nodo = el.firstChild
              if (!nodo || nodo.nodeType !== Node.TEXT_NODE) continue
              const texto = nodo.textContent ?? ''
              for (const palabra of texto.matchAll(/\S+/g)) {
                // Hasta 12 letras no se parte nunca; las de 13 y 14 solo en 320 px, donde la columna mide 70 px.
                if (palabra[0].length > 12 && ancho < 360) continue
                const rango = document.createRange()
                rango.setStart(nodo, palabra.index ?? 0)
                rango.setEnd(nodo, (palabra.index ?? 0) + palabra[0].length)
                const renglones = new Set([...rango.getClientRects()].map((r) => Math.round(r.top)))
                if (renglones.size > 1) hallados.push(`${texto}: "${palabra[0]}"`)
              }
            }
            return hallados
          }, width)
          expect(partidas, `${width}×${height} giro ${giro}: palabras partidas`).toEqual([])
        }
      }
    }
  })

  test('sin nada marcado, las cuatro hojas tampoco se desplazan', async ({ page }, testInfo) => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(testInfo.project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
    // La misma holgura que la matriz con marcas.
    test.setTimeout(180_000)
    /*
     * El estado vacío ocupa más alto que el lleno: Sellos lleva el aviso de que todo está por
     * estrenar y Podio y Gustos, sus propias invitaciones. Se mide igual, sin sembrar marcas.
     */
    await page.setViewportSize({ width: 320, height: 568 })
    await openApp(page)
    await waitForMap(page)
    await abrirHoja(page)

    for (const [width, height] of TAMANOS) {
      await page.setViewportSize({ width, height })
      for (const nombre of ['Sellos', 'Podio', 'Gustos', 'Lugares']) {
        await comprobarHoja(page, width, height, nombre)
      }
    }
  })

  test('las pestañas funcionan con el teclado y Escape cierra la hoja', async ({ page }) => {
    await conMarcas(page)
    const hoja = await abrirHoja(page)
    await expect(hoja.getByRole('tab', { name: 'Sellos' })).toBeFocused()

    await page.keyboard.press('ArrowRight')
    await expect(hoja.getByRole('tab', { name: 'Podio' })).toHaveAttribute('aria-selected', 'true')
    await expect(hoja.getByRole('tab', { name: 'Podio' })).toBeFocused()

    await page.keyboard.press('End')
    await expect(hoja.getByRole('tab', { name: 'Lugares' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    await page.keyboard.press('Home')
    await expect(hoja.getByRole('tab', { name: 'Sellos' })).toHaveAttribute('aria-selected', 'true')

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('en inglés las hojas cambian de idioma', async ({ page }) => {
    await conMarcas(page, 'en')
    const hoja = await abrirHoja(page, 'Your Zibatá')
    expect(await nombresDePestañas(hoja)).toEqual(['Stamps', 'Podium', 'Tastes', 'Places'])
  })

  test('sin violaciones graves de accesibilidad en ninguna de las cuatro hojas', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await conMarcas(page)
    const hoja = await abrirHoja(page)
    for (const nombre of ['Sellos', 'Podio', 'Gustos', 'Lugares']) {
      await hoja.getByRole('tab', { name: nombre }).click()
      // Con movimiento reducido WebKit deja la transición en 0,00001 s, no en cero: la primera lectura tras el
      // clic aún ve el color de partida. Dos cuadros de pintura y el estilo ya es el final.
      await expect(hoja.getByRole('tab', { name: nombre })).toHaveAttribute('aria-selected', 'true')
      await page.evaluate(
        () => new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin))),
      )
      // Se repite hasta que quede limpio: con el corredor del CI cargado dos cuadros no bastan y axe
      // lee el color a medio asentar (una pestaña distinta cada vez). Una violación real no se va.
      await expect
        .poll(
          async () =>
            (
              await new AxeBuilder({ page })
                .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
                .exclude('canvas.maplibregl-canvas')
                .analyze()
            ).violations
              .filter(
                (violation) => violation.impact === 'serious' || violation.impact === 'critical',
              )
              .map((violation) => ({
                id: violation.id,
                targets: violation.nodes.map((node) => node.target.join(' ')),
              })),
          { message: `hoja ${nombre}`, timeout: 15_000 },
        )
        .toEqual([])
    }
  })
})
