import { expect, test } from './base.ts'
import {
  elegirZona,
  isMobile,
  openApp,
  panel,
  rutaZona,
  waitForMap,
  ZONA_GRANDE,
} from './helpers.ts'

test.describe('capas y alineación @mapa', () => {
  test('las etiquetas de las zonas quedan por debajo del panel lateral', async ({ page }) => {
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    await waitForMap(page)
    test.skip(isMobile(page), 'El panel lateral es de escritorio; en móvil es la hoja inferior.')
    await expect(panel(page)).toBeVisible()
    // Se arrastra el mapa hacia el panel para que las etiquetas pasen por debajo de él.
    const side = await page.locator('aside[data-panel]').boundingBox()
    const y = (side?.y ?? 0) + (side?.height ?? 0) / 2
    await page.mouse.move(420, y)
    await page.mouse.down()
    await page.mouse.move(700, y, { steps: 12 })
    await page.mouse.move(820, y, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(900)

    const covered = await page.evaluate(() => {
      const side = document.querySelector('aside[data-panel]')?.getBoundingClientRect()
      if (!side) return { checked: 0, leaks: ['sin panel'] }
      const leaks: string[] = []
      let checked = 0
      for (const marker of document.querySelectorAll<HTMLElement>('button[data-mode]')) {
        const box = marker.getBoundingClientRect()
        const left = Math.max(box.left, side.left)
        const right = Math.min(box.right, side.right)
        const top = Math.max(box.top, side.top)
        const bottom = Math.min(box.bottom, side.bottom)
        if (right - left < 2 || bottom - top < 2) continue
        checked++
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        if (!hit?.closest('aside[data-panel]')) leaks.push(marker.getAttribute('aria-label') ?? '?')
      }
      return { checked, leaks }
    })
    expect(covered.checked).toBeGreaterThan(0)
    expect(covered.leaks).toEqual([])
  })

  test('ninguna línea se pinta sobre una gota, en ningún nivel de zoom', async ({ page }) => {
    // Un tallo sin alto sale del documento: se apunta cada marcador al entrar, para mirar los de todas las zonas.
    await page.addInitScript(() => {
      const marcadores = new Set<HTMLElement>()
      Object.assign(window, { __marcadores: marcadores })
      new MutationObserver(() => {
        for (const m of document.querySelectorAll<HTMLElement>('.maplibregl-marker'))
          marcadores.add(m)
      }).observe(document, { childList: true, subtree: true })
    })
    await openApp(page)
    await waitForMap(page)

    /*
     * La regla: la gota manda sobre la línea. Un tallo cruzando la gota de otra plaza tapa justo el
     * objeto que señala, y pasaba de verdad (el tallo de Centro Zibatá sobre la gota de Xëni, a dos
     * niveles de zoom de la vista inicial).
     *
     * Se comprueba la regla y no el síntoma: en vez de buscar cruces, que dependen de dónde esté la
     * cámara, se mira que ningún tallo tenga un z-index que llegue al de ninguna gota. Si las bandas
     * de `PlazaMarkers` se tocan, esto falla aunque en esa vista no se solape nada.
     */
    const bandas = async () =>
      page.evaluate(() => {
        const tallos: number[] = []
        const gotas: number[] = []
        const { __marcadores } = window as unknown as { __marcadores: Set<HTMLElement> }
        for (const marcador of __marcadores) {
          const z = Number(marcador.style.zIndex) || 0
          const gota = marcador.querySelector('button[data-mode]')
          const tallo = marcador.querySelector('[class*="stem"]')
          if (gota) gotas.push(z)
          else if (tallo) tallos.push(z)
        }
        return {
          mayorTallo: Math.max(...tallos, -1),
          menorGota: Math.min(...gotas, Infinity),
          tallos: tallos.length,
          gotas: gotas.length,
        }
      })

    const inicial = await bandas()
    expect(inicial.tallos).toBeGreaterThan(0)
    expect(inicial.gotas).toBeGreaterThan(0)
    expect(inicial.mayorTallo).toBeLessThan(inicial.menorGota)

    // Y se repite moviendo la cámara: el reparto por cercanía cambia con ella, las bandas no.
    // Se arrastra en vez de pulsar el botón de acercar porque en móvil ese botón no se dibuja.
    const caja = await page.locator('canvas').first().boundingBox()
    const centro = {
      x: (caja?.x ?? 0) + (caja?.width ?? 0) / 2,
      y: (caja?.y ?? 0) + (caja?.height ?? 0) / 2,
    }
    for (const desvio of [80, -140, 60]) {
      await page.mouse.move(centro.x, centro.y)
      await page.mouse.down()
      await page.mouse.move(centro.x + desvio, centro.y + desvio, { steps: 10 })
      await page.mouse.up()
      await page.waitForTimeout(700)
      const ahora = await bandas()
      expect(ahora.mayorTallo).toBeLessThan(ahora.menorGota)
    }
  })

  test('ningún marcador puede taparle el clic a los controles del mapa', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    await expect(page.getByRole('button', { name: 'Volver a la vista de Zibatá' })).toBeVisible()

    /*
     * Los marcadores se ordenan entre sí con un z-index por cercanía que llega a ~11 000, y los
     * controles valen 10. Mientras la capa de marcadores no sea un contexto de apilamiento propio,
     * esos números compiten con los del resto de la interfaz y ganan: una gota caía sobre el botón
     * de acercar y se quedaba con el clic.
     *
     * Se comprueba metiendo en esa capa una pieza que pide el z-index más alto que puede pedir y
     * que cubre el mapa entero. Si la capa está aislada, no llega a ningún control. Con una pieza de
     * prueba y no arrastrando el mapa hasta que una gota real caiga encima, porque dónde cae depende
     * de la cámara, del zoom y del solucionador de colisiones: el mismo arrastre la deja en sitios
     * distintos en cada uno de los cuatro proyectos, y la prueba quedaría o frágil o vacía.
     */
    const tapados = await page.evaluate(() => {
      const capa = document.querySelector('.maplibregl-canvas-container')
      const controles = document.querySelector('fieldset')
      if (!capa || !controles) return ['sin capa de marcadores o sin controles']
      const intruso = document.createElement('div')
      intruso.style.cssText = 'position:absolute;inset:0;z-index:99999'
      capa.append(intruso)
      const perdidos: string[] = []
      for (const boton of controles.querySelectorAll<HTMLElement>('button')) {
        const caja = boton.getBoundingClientRect()
        if (caja.width === 0) continue
        const encima = document.elementFromPoint(
          caja.left + caja.width / 2,
          caja.top + caja.height / 2,
        )
        if (encima?.closest('button') !== boton)
          perdidos.push(boton.getAttribute('aria-label') ?? '?')
      }
      intruso.remove()
      return perdidos
    })
    expect(tapados).toEqual([])
  })

  test('en la cabecera de una zona, el enlace que baja a otra línea guarda el mismo espacio que el resto', async ({
    page,
  }) => {
    // Lo que se fija es el espacio vertical que calcula el navegador, no dónde cae el salto de línea (que
    // depende del ancho de cada pantalla): el renglón de la dirección separa sus líneas igual que la
    // cabecera separa sus bloques.
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    const region = panel(page)
    await expect(region.getByRole('link', { name: /Cómo llegar a la zona/ })).toBeVisible()
    const [entreBloques, entreLineas] = await region.evaluate((el) => {
      const cabecera = el.querySelector('[class*="_header_"]') as HTMLElement
      const direccion = el.querySelector('[class*="_address_"]') as HTMLElement
      return [getComputedStyle(cabecera).rowGap, getComputedStyle(direccion).rowGap]
    })
    expect(entreBloques).toBe('12px')
    expect(entreLineas).toBe(entreBloques)
  })

  test('las pastillas de categoría del panel arrancan alineadas con el resto del contenido', async ({
    page,
  }) => {
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    await waitForMap(page)
    const region = panel(page)
    const heading = region.getByRole('heading', { level: 2 }).first()
    // Con varios sectores en la zona, la primera fila es la de sectores; con uno, la de categorías.
    const firstChip = region
      .getByRole('list', { name: /^(Categorías|Sectores)$/ })
      .getByRole('link')
      .first()
    await expect(firstChip).toBeVisible()
    const [headingBox, chipBox] = [await heading.boundingBox(), await firstChip.boundingBox()]
    expect(Math.abs((chipBox?.x ?? 0) - (headingBox?.x ?? 99))).toBeLessThanOrEqual(1)
  })

  test('la flecha de desplazamiento aparece sobre el mapa y va centrada con las pastillas', async ({
    page,
  }) => {
    // Con una categoría puesta el carril es siempre el de las categorías: con dos sectores con locales la
    // portada enseña solo los sectores (dos cápsulas) y ahí no hay nada que desplazar.
    await openApp(page, { path: 'categoria/desayunos-y-cafe' })
    await waitForMap(page)
    test.skip(isMobile(page), 'Las flechas son un atajo de ratón; con el dedo basta el gesto.')
    // La barra de filtros tiene que quedar acotada al ancho de la pantalla: si crece hasta su ancho
    // de contenido, el carril nunca desborda por dentro y la flecha no llega a aparecer.
    const rail = page.locator('[data-variant="floating"]')
    const arrow = rail.locator('[data-side="end"]')
    await expect(arrow).toBeVisible()
    const [arrowBox, chipBox] = [
      await arrow.boundingBox(),
      await rail.getByRole('link').first().boundingBox(),
    ]
    const centro = (box: { y: number; height: number } | null) =>
      (box?.y ?? 0) + (box?.height ?? 0) / 2
    expect(Math.abs(centro(arrowBox) - centro(chipBox))).toBeLessThanOrEqual(1)
    expect(Math.abs((arrowBox?.height ?? 0) - (chipBox?.height ?? 99))).toBeLessThanOrEqual(1)
  })

  test('las zonas en obra son el mismo pin, hueco y sin globo, con "Próximamente" para lectores', async ({
    page,
  }) => {
    // Con una pantalla de teléfono pueden pisar todas una zona abierta y entonces no se dibuja ninguna: en el CI pasaba a ratos.
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page)
    await waitForMap(page)
    const soon = page.locator('.maplibregl-marker [data-proximamente]')
    await expect(soon.first()).toBeAttached()
    // Las que pisan una zona abierta se apartan, así que en la vista inicial puede quedar solo una.
    expect(await soon.count()).toBeGreaterThanOrEqual(1)
    for (const pin of await soon.all()) {
      // Sin globo de número: no tiene locales que contar.
      await expect(pin.locator('[class*="numero"]')).toHaveCount(0)
    }
    // El texto "Próximamente" no se ve: lo dicen el borde punteado y el pin hueco.
    const lectores = page.locator('.maplibregl-marker .visually-hidden', {
      hasText: 'Próximamente',
    })
    expect(await lectores.count()).toBeGreaterThanOrEqual(1)
  })
  test('ningún marcador con foco de teclado queda fuera de la vista, a ningún zoom', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const fuera = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button[data-mode],a[data-modo]')]
          .filter(
            (e) =>
              e.tabIndex >= 0 &&
              !e.inert &&
              e.dataset.mode !== 'hidden' &&
              e.dataset.modo !== 'oculto',
          )
          .filter((e) => {
            const r = e.getBoundingClientRect()
            return (
              r.width > 0 &&
              (r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight)
            )
          })
          .map((e) => e.getAttribute('aria-label')),
      )
    for (const paso of [0, 1]) {
      // Con el selector de zonas se acerca la cámara igual que lo haría quien navega, en cualquier pantalla.
      if (paso) {
        await elegirZona(page, ZONA_GRANDE.name)
        await page.waitForTimeout(1500)
      }
      // La cámara puede seguir volando en una máquina lenta: se espera a que el reparto se asiente.
      await expect
        .poll(fuera, { message: `tras ${paso} acercamientos`, timeout: 10_000 })
        .toEqual([])
    }
  })

  test('el pico no se desliza de lado al aparecer el nombre: queda sobre su punto en cada fotograma', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    // Fotograma a fotograma durante el acercamiento: el cuerpo del pin con nombre tiene que quedar centrado en su contenedor.
    const medicion = page.evaluate(
      () =>
        new Promise<{ peor: number; muestras: number }>((resolver) => {
          let peor = 0
          let muestras = 0
          const inicio = performance.now()
          const paso = () => {
            for (const b of document.querySelectorAll<HTMLElement>(
              'button[data-mode="full"],button[data-mode="left"]',
            )) {
              const cuerpo = Number.parseFloat(
                getComputedStyle(b.querySelector('[data-etapa]') ?? b).getPropertyValue(
                  '--pin-cuerpo',
                ),
              )
              const r = b.getBoundingClientRect()
              const p = b.parentElement?.getBoundingClientRect()
              if (!p || Number.isNaN(cuerpo)) continue
              const centroDelCuerpo =
                b.dataset.mode === 'full' ? r.left + cuerpo / 2 : r.right - cuerpo / 2
              peor = Math.max(peor, Math.abs(centroDelCuerpo - (p.left + p.width / 2)))
              muestras++
            }
            if (performance.now() - inicio < 4000) requestAnimationFrame(paso)
            else resolver({ peor, muestras })
          }
          requestAnimationFrame(paso)
        }),
    )
    await elegirZona(page, ZONA_GRANDE.name)
    const peor = await medicion
    expect(peor.muestras).toBeGreaterThan(0)
    expect(peor.peor).toBeLessThanOrEqual(1)
  })
  test('con una zona elegida el resto de los marcadores pasa a segundo plano, y vuelve al soltarla', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const estados = () =>
      page.evaluate(() => {
        const cuenta: Record<string, number> = {}
        for (const b of document.querySelectorAll<HTMLElement>('button[data-mode][data-state]')) {
          if (b.dataset.mode === 'hidden') continue
          const s = b.dataset.state ?? '?'
          cuenta[s] = (cuenta[s] ?? 0) + 1
        }
        return cuenta
      })
    expect((await estados()).dimmed ?? 0).toBe(0)
    await elegirZona(page, ZONA_GRANDE.name)
    await page.waitForTimeout(1500)
    const con = await estados()
    expect(con.selected).toBe(1)
    expect(con.dimmed ?? 0).toBeGreaterThan(0)
    expect(con.idle ?? 0).toBe(0)
    await elegirZona(page, null)
    await page.waitForTimeout(1500)
    expect((await estados()).dimmed ?? 0).toBe(0)
  })

  for (const [nombre, ancho, alto] of [
    ['teléfono', 390, 844],
    ['cuarto de pantalla', 960, 540],
    ['16:9', 1920, 1080],
    ['32:9', 3840, 1080],
  ] as const) {
    test(`los pines con forma no se pisan, en ${nombre}`, async ({ page }, testInfo) => {
      // Cada caso fija su propio tamaño de ventana: en los proyectos con un dispositivo emulado (pantalla táctil, WebKit móvil, sin
      // rueda) lo que mide es el dispositivo y no la ventana, y no aporta nada más que ruido.
      test.skip(testInfo.project.name !== 'desktop', 'Fija su propio tamaño: solo en escritorio')
      await page.setViewportSize({ width: ancho, height: alto })
      await openApp(page)
      await waitForMap(page)
      // Un poco más cerca de la vista inicial, donde ya hay pines con nombre.
      await page.mouse.move(ancho * 0.5, alto * 0.55)
      for (let i = 0; i < 3; i++) {
        await page.mouse.wheel(0, -300)
        await page.waitForTimeout(500)
      }
      await page.waitForTimeout(1200)
      const medir = () =>
        page.evaluate(() => {
          const cuerpo = (e: Element) =>
            Number.parseFloat(getComputedStyle(e).getPropertyValue('--pin-cuerpo'))
          const escalaCss = (e: Element) =>
            Number.parseFloat(getComputedStyle(e).getPropertyValue('--pin-escala'))
          const pines = [
            ...document.querySelectorAll<HTMLElement>('[data-etapa="completo"]'),
          ].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('[data-fantasma]'))
          const cajas = [
            // Los "dot" son el último recurso (apilados a propósito para que ninguna zona desaparezca): no cuentan.
            ...document.querySelectorAll<HTMLElement>(
              'button[data-mode]:not([data-mode="hidden"]):not([data-mode="dot"])',
            ),
            ...document.querySelectorAll<HTMLElement>('[data-modo]:not([data-modo="oculto"])'),
          ]
            .map((e) => (e.dataset.mode ? e : (e.firstElementChild ?? e)).getBoundingClientRect())
            // Los círculos de lejos pueden rozarse: es la vista de conjunto. Lo que se mide es lo que ya tiene forma de pin.
            .filter((r) => r.width > 20 && r.height > 20)
          const solapes: string[] = []
          for (let i = 0; i < cajas.length; i++)
            for (let j = i + 1; j < cajas.length; j++) {
              const a = cajas[i] as DOMRect
              const b = cajas[j] as DOMRect
              const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
              const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
              if (w > 3 && h > 3)
                solapes.push(
                  `${Math.round(a.left)},${Math.round(a.top)},${Math.round(a.width)}x${Math.round(a.height)} con ${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)}x${Math.round(b.height)}`,
                )
            }
          return {
            pines: pines.length,
            alto: pines[0] ? Math.min(...pines.map((p) => p.getBoundingClientRect().height)) : 0,
            cuerpo: pines[0] ? cuerpo(pines[0]) : 0,
            escala: pines[0] ? escalaCss(pines[0]) : 0,
            solapes,
          }
        })
      // Al terminar el gesto el reparto se asienta en un par de fotogramas: se espera a que no queden solapes en vez de medir a ciegas.
      await expect.poll(async () => (await medir()).solapes, { timeout: 4000 }).toEqual([])
      // El click llega a quien se ve: en el centro de cada marcador con forma, lo que hay encima es él mismo (un pin más grande
      // apila más, y ahí es donde un marcador roba el toque a otro).
      const robados = () =>
        page.evaluate(() =>
          [
            ...document.querySelectorAll<HTMLElement>(
              'button[data-mode]:not([data-mode="hidden"]):not([data-mode="dot"]), [data-modo]:not([data-modo="oculto"])',
            ),
          ]
            .filter((e) => e.getBoundingClientRect().width > 20)
            .filter((e) => {
              const r = e.getBoundingClientRect()
              const x = r.left + r.width / 2
              const y = r.top + r.height / 2
              if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false
              const arriba = document.elementFromPoint(x, y)
              // Solo cuenta lo que le quita el toque otro marcador; un panel o una hoja encima es cosa de su propia prueba.
              const otro = arriba?.closest('button[data-mode], [data-modo]')
              return !!otro && otro !== e && !e.contains(arriba)
            })
            .map((e) => e.getAttribute('aria-label')),
        )
      await expect.poll(robados, { timeout: 4000 }).toEqual([])
      // La forma se mide sobre pines completos a la vista, que en las pantallas chicas salen dos pasos de rueda más cerca.
      for (let i = 0; i < 2; i++) {
        await page.mouse.wheel(0, -300)
        await page.waitForTimeout(500)
      }
      await expect.poll(async () => (await medir()).pines, { timeout: 4000 }).toBeGreaterThan(0)
      const medida = await medir()
      // La variable CSS y el cuerpo que se ve son la misma cuenta (el pico va aparte, en el margen).
      expect(medida.cuerpo).toBeCloseTo(32 * medida.escala, 1)
      expect(Math.abs(medida.alto - medida.cuerpo)).toBeLessThanOrEqual(1)
      // El pin no crece al acercar (propietario, 2026-12-25): la escala es 1 aunque se haya acercado el mapa.
      expect(medida.escala).toBe(1)
    })
  }

  test('una pantalla grande no agranda los pines, tampoco al redimensionar sin recargar', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Fija su propio tamaño: solo en escritorio')
    await page.setViewportSize({ width: 1920, height: 1080 })
    await openApp(page)
    await waitForMap(page)
    const escala = () =>
      page.evaluate(() => {
        const pin = [...document.querySelectorAll<HTMLElement>('[data-etapa]')].find(
          (e) => e.getBoundingClientRect().width > 0 && !e.closest('[data-fantasma]'),
        )
        return pin ? Number.parseFloat(getComputedStyle(pin).getPropertyValue('--pin-escala')) : 0
      })
    await expect.poll(escala).toBe(1)
    await page.setViewportSize({ width: 960, height: 540 })
    await expect.poll(escala, { timeout: 5000 }).toBe(1)
  })

  test('el presupuesto de pines de la vista lejana cuenta solo lo que está a la vista, también tras acercar y mover el mapa', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Fija su propio tamaño: solo en escritorio')
    await page.setViewportSize({ width: 390, height: 844 })
    await openApp(page)
    await waitForMap(page)
    // Las zonas a la vista (entre la barra de arriba, la hoja y los controles, a 390 × 844) y cuántas de ellas son pin (no círculo).
    const aLaVista = () =>
      page.evaluate(() => {
        const visibles = [...document.querySelectorAll<HTMLElement>('button[data-mode]')].filter(
          (b) => {
            const r = b.getBoundingClientRect()
            return (
              b.dataset.mode !== 'hidden' &&
              r.width > 0 &&
              r.left >= 8 &&
              r.right <= innerWidth - 64 &&
              r.top >= 180 &&
              r.bottom <= innerHeight - 120
            )
          },
        )
        const pines = visibles.filter((b) => !b.hasAttribute('data-lejos'))
        return { visibles: visibles.length, pines: pines.length }
      })
    const comprobar = async () => {
      await page.waitForTimeout(1500)
      const { visibles, pines } = await aLaVista()
      expect(visibles).toBeGreaterThan(0)
      // Nunca menos de tres pines (o todos, si hay menos de tres zonas a la vista).
      expect(pines).toBeGreaterThanOrEqual(Math.min(3, visibles))
    }
    await comprobar()
    // Se acerca hacia el sur y luego se arrastra el mapa: las zonas más grandes pueden salir de la vista.
    await page.mouse.move(195, 560)
    for (let i = 0; i < 2; i++) {
      await page.mouse.wheel(0, -300)
      await page.waitForTimeout(400)
    }
    await comprobar()
    await page.mouse.move(195, 560)
    await page.mouse.down()
    await page.mouse.move(195, 260, { steps: 10 })
    await page.mouse.up()
    await comprobar()
  })
})
