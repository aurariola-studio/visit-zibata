import { expect, test } from './base.ts'
import { elegirZona, isMobile, openApp, panel, waitForMap, ZONA_GRANDE } from './helpers.ts'

test.describe('capas y alineación @mapa', () => {
  test('las etiquetas de las zonas quedan por debajo del panel lateral', async ({ page }) => {
    await openApp(page, { path: `zona/${ZONA_GRANDE.slug}` })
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
        for (const marcador of document.querySelectorAll<HTMLElement>('.maplibregl-marker')) {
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
    await openApp(page, { path: `zona/${ZONA_GRANDE.slug}` })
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
    await openApp(page, { path: `zona/${ZONA_GRANDE.slug}` })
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
    for (const paso of [0, 1]) {
      // Con el selector de zonas se acerca la cámara igual que lo haría quien navega, en cualquier pantalla.
      if (paso) {
        await elegirZona(page, ZONA_GRANDE.name)
        await page.waitForTimeout(1500)
      }
      const fuera = await page.evaluate(() =>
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
      expect(fuera, `tras ${paso} acercamientos`).toEqual([])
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
})
