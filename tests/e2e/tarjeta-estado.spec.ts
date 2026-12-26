import { expect, test } from './base.ts'
import { openApp, panel, SECTOR_GRANDE, waitForSheet } from './helpers.ts'

/**
 * La fila de estado de la tarjeta ("Abierto hasta 02:00", "Cerrado, abre mañana 09:00").
 *
 * Lo que se fija aquí es el equilibrio que se eligió el 2026-12-25 con medidas reales: la tarjeta
 * lleva una fila más y no puede quedar ni alta ni apretada.
 *
 *  - Alta: 93 px es lo que da sumar la fila sin tocar el relleno. Intermedia, la elegida, mide 85.
 *    El tope es 88 y no 85 para dejar margen a la tipografía de otro sistema (WebKit en Linux).
 *  - Apretada: con el relleno al mínimo la tarjeta vuelve a medir casi 76 px, pero las filas se tocan.
 *    Lo que lo delata no es el alto sino la proporción entre la distancia de una tarjeta a la siguiente
 *    y la de una fila a la siguiente dentro de la misma tarjeta: 1,72 antes, 1,62 la elegida y 1,49 la
 *    apretada. El piso es 1,55.
 *
 * Se mide sobre la lista entera del sector más grande (más de cien tarjetas reales), y no sobre una
 * muestra, para que entren los peores datos que existen: el nombre más largo, la hora más larga y los
 * giros que pasan a "+N".
 */
const ALTO_MAXIMO = 88
const PROPORCION_MINIMA = 1.55

test.describe('La fila de estado de la tarjeta', () => {
  test.beforeEach(async ({ page }) => {
    // Un viernes a las 22:30: hay de todo (abiertos pasada la medianoche, cerrados que abren mañana y
    // el día siguiente, sin horario y en obra). Fijar la hora evita que la prueba dependa de cuándo corra.
    await page.clock.setFixedTime(new Date('2026-12-25T22:30:00-06:00'))
  })

  async function abrirLista(page: Parameters<typeof openApp>[0]) {
    if (!SECTOR_GRANDE) throw new Error('la guía necesita un sector con locales')
    await openApp(page, { path: `sector/${SECTOR_GRANDE.slug.es}` })
    await waitForSheet(page)
    const tarjetas = panel(page).locator('article')
    await expect(tarjetas.first()).toBeVisible()
    return tarjetas
  }

  for (const ancho of [320, 360]) {
    test(`a ${ancho} px ninguna tarjeta pasa de ${ALTO_MAXIMO} px ni queda apretada`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: 780 })
      const tarjetas = await abrirLista(page)
      const medidas = await tarjetas.evaluateAll((articulos) => {
        const filasDe = (articulo: Element) => {
          const cuerpo = articulo.querySelector('a')?.lastElementChild
          return cuerpo ? [...cuerpo.children] : []
        }
        const tope = (e: Element) => e.getBoundingClientRect().top
        const altos = articulos.map((a) => a.getBoundingClientRect().height)
        // La proporción se toma en pares de tarjetas seguidas con cuatro filas (zona incluida).
        const proporciones: number[] = []
        for (let i = 0; i + 1 < articulos.length; i++) {
          const filas = filasDe(articulos[i] as Element)
          const siguiente = filasDe(articulos[i + 1] as Element)
          if (filas.length !== 4 || siguiente.length === 0) continue
          let suma = 0
          for (let f = 1; f < filas.length; f++)
            suma += tope(filas[f] as Element) - tope(filas[f - 1] as Element)
          const interno = suma / (filas.length - 1)
          const entre = tope(siguiente[0] as Element) - tope(filas[filas.length - 1] as Element)
          proporciones.push(entre / interno)
        }
        return {
          altoMaximo: Math.max(...altos),
          proporcionMinima: Math.min(...proporciones),
          pares: proporciones.length,
        }
      })
      expect(medidas.pares, 'sin tarjetas de cuatro filas no se mide nada').toBeGreaterThan(5)
      expect(medidas.altoMaximo).toBeLessThanOrEqual(ALTO_MAXIMO)
      expect(medidas.proporcionMinima).toBeGreaterThanOrEqual(PROPORCION_MINIMA)
    })
  }

  test('a 320 px la hora se lee entera, sin puntos suspensivos', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 780 })
    const tarjetas = await abrirLista(page)
    const cortadas = await tarjetas.evaluateAll((articulos) =>
      articulos
        .map((a) => a.querySelector<HTMLElement>('[data-estado]'))
        .filter((fila): fila is HTMLElement => fila !== null && fila.scrollWidth > fila.clientWidth)
        .map((fila) => fila.textContent),
    )
    expect(cortadas).toEqual([])
  })

  test('cada tarjeta dice su estado con palabras y no se repite la leyenda del punto', async ({
    page,
  }) => {
    const tarjetas = await abrirLista(page)
    const sinEstado = await tarjetas.evaluateAll(
      (articulos) =>
        articulos.filter((a) => !a.querySelector('[data-estado]')?.textContent?.trim()).length,
    )
    expect(sinEstado).toBe(0)
    // El punto de la foto ya no existe: ningún elemento oculto "Abierto ahora, Nombre".
    await expect(panel(page).getByText(/^Abierto ahora, /)).toHaveCount(0)
  })
})
