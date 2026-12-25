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
async function conMarcas(page: Page, idioma: 'es' | 'en' = 'es') {
  const [primero, segundo, tercero] = TRES_LOCALES
  const favoritos = [primero.id, segundo.id, tercero.id]
  const visitas = {
    [primero.id]: ['2026-10-01', '2026-10-20'],
    [segundo.id]: ['2026-10-11'],
    [tercero.id]: ['2026-10-02'],
  }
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

    // Gustos: el tipo de lugar, con cuántos de los tuyos caen en él.
    await hoja.getByRole('tab', { name: 'Gustos' }).click()
    const gustos = hoja.getByRole('listitem')
    expect(await gustos.count()).toBeGreaterThan(0)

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
    expect(await nombresDePestañas(hoja)).toEqual(['Stamps', 'Podium', 'Likes', 'Places'])
  })

  test('sin violaciones graves de accesibilidad en ninguna de las cuatro hojas', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await conMarcas(page)
    const hoja = await abrirHoja(page)
    for (const nombre of ['Sellos', 'Podio', 'Gustos', 'Lugares']) {
      await hoja.getByRole('tab', { name: nombre }).click()
      // La pestaña elegida cambia de color con una transición corta: axe mide cuando ya se asentó,
      // no a medio camino (WebKit lo pillaba entre el fondo claro y el verde).
      await expect(hoja.getByRole('tab', { name: nombre })).toHaveAttribute('aria-selected', 'true')
      await page.waitForTimeout(400)
      const violations = (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .exclude('canvas.maplibregl-canvas')
          .analyze()
      ).violations
        .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
        .map((violation) => ({
          id: violation.id,
          targets: violation.nodes.map((node) => node.target.join(' ')),
        }))
      expect(violations, `hoja ${nombre}`).toEqual([])
    }
  })
})
