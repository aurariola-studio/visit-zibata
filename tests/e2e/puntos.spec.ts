import { expect, type Page, test } from './base.ts'
import { dataset, openApp, waitForMap } from './helpers.ts'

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
          // Dentro van el pin (con el nombre) y la copia oculta que mide el nombre entero.
          const nombre = enlace.querySelector<HTMLElement>('[class*="nombre"]') as HTMLElement
          const medida = enlace.querySelector<HTMLElement>('[class*="medida"]')
          const marco = enlace.getBoundingClientRect()
          return {
            falta: Math.max(0, (medida?.offsetWidth ?? 0) - nombre.offsetWidth),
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
})
