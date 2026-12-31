import { expect, type Page, test } from './base.ts'
import { dataset, elegirZona, openApp, waitForMap, ZONA_GRANDE } from './helpers.ts'

/** Los locales que son punto de interés, del nombre de punto más largo al más corto. */
const puntos = dataset.plazas
  .filter((plaza) => plaza.tipo === 'punto' && plaza.active)
  .sort((a, b) => b.name.length - a.name.length)
  .flatMap((punto) => dataset.places.filter((place) => place.active && place.plazaId === punto.id))

async function saleEntero(page: Page, place: (typeof puntos)[number] | undefined) {
  test.skip(!place, 'El dataset no tiene puntos de interés')
  await openApp(page, { path: `lugar/${place?.slug}` })
  await waitForMap(page)
  const marcador = page.locator('.maplibregl-marker a[aria-current="page"]')
  await expect(marcador).toHaveAttribute('data-modo', /derecha|izquierda/, { timeout: 30_000 })
  await expect
    .poll(
      () =>
        marcador.evaluate((enlace) => {
          // El pin (con el nombre) se compara con la copia sin ver que mide el nombre entero, que va fuera del marcador.
          const nombre = enlace.querySelector<HTMLElement>('[class*="nombre"]') as HTMLElement
          const medida = [...document.querySelectorAll<HTMLElement>('[class*="_medida_"]')].find(
            (copia) => copia.textContent === nombre.textContent,
          )
          const marco = enlace.getBoundingClientRect()
          return {
            falta: medida?.offsetWidth ? Math.max(0, medida.offsetWidth - nombre.offsetWidth) : -1,
            recortado: nombre.scrollWidth > nombre.clientWidth + 1,
            fuera: marco.left < 0 || marco.right > window.innerWidth,
          }
        }),
      { timeout: 15_000 },
    )
    .toEqual({ falta: 0, recortado: false, fuera: false })
}

test.describe('Puntos de interés @mapa', () => {
  // El más largo es el que menos sitio tiene; el más corto, el que Safari recortaba a dos letras.
  test('el nombre sale completo y dentro de la pantalla, el más largo', async ({ page }) => {
    await saleEntero(page, puntos[0])
  })

  test('el nombre sale completo y dentro de la pantalla, el más corto', async ({ page }) => {
    await saleEntero(page, puntos.at(-1))
  })

  test('el nombre más largo también cabe entero en un teléfono de 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await saleEntero(page, puntos[0])
  })

  test('un pin que no muestra nada sale del documento y vuelve al verse', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    const reparto = () =>
      page.evaluate(() => {
        const piezas = [
          ...document.querySelectorAll<HTMLElement>('.maplibregl-marker > :first-child'),
        ]
        const vacios = piezas.filter(
          (pieza) =>
            pieza.dataset.mode === 'hidden' ||
            pieza.dataset.modo === 'oculto' ||
            (pieza.tagName === 'SPAN' && pieza.dataset.lift === '0'),
        )
        // Cada punto tiene su nombre medido fuera del mapa: hay puntos fuera si hay más nombres que marcadores.
        const nombres = document.querySelectorAll('[class*="_medida_"]').length
        const enElMapa = document.querySelectorAll('.maplibregl-marker a[data-modo]').length
        return {
          vacios: vacios.length,
          hayFuera: enElMapa < nombres,
          visibles: document.querySelectorAll('.maplibregl-marker [data-mode], a[data-modo]')
            .length,
        }
      })
    const asentado = expect.objectContaining({ vacios: 0 })
    await expect
      .poll(reparto, { timeout: 15_000 })
      .toEqual(expect.objectContaining({ vacios: 0, hayFuera: true }))
    const antes = (await reparto()).visibles
    // Acercar y volver: los que salieron mientras tanto tienen que estar otra vez.
    await elegirZona(page, ZONA_GRANDE.name)
    await expect.poll(reparto, { timeout: 15_000 }).toEqual(asentado)
    await elegirZona(page, null)
    await page.getByRole('button', { name: 'Volver a la vista de Zibatá' }).click()
    await expect
      .poll(async () => (await reparto()).visibles, { timeout: 15_000 })
      .toBeGreaterThanOrEqual(antes - 2)
    await expect.poll(reparto, { timeout: 15_000 }).toEqual(asentado)
  })
})
