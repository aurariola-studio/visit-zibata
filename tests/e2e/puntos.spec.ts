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
    // Se guardan todos los marcadores, también los que luego salen: React sigue escribiendo en ellos estando fuera.
    await page.addInitScript(() => {
      const vistos = new Set<HTMLElement>()
      Object.assign(window, { __marcadores: vistos })
      new MutationObserver(() => {
        for (const marcador of document.querySelectorAll<HTMLElement>('.maplibregl-marker'))
          vistos.add(marcador)
      }).observe(document, { childList: true, subtree: true })
    })
    await openApp(page)
    await waitForMap(page)
    const reparto = () =>
      page.evaluate(() => {
        const marcadores = (window as unknown as { __marcadores: Set<HTMLElement> }).__marcadores
        let vaciosDentro = 0
        let llenosFuera = 0
        let fuera = 0
        for (const marcador of marcadores) {
          const pieza = marcador.firstElementChild as HTMLElement | null
          if (!pieza) continue
          const vacio =
            pieza.dataset.mode === 'hidden' ||
            pieza.dataset.modo === 'oculto' ||
            (pieza.tagName === 'SPAN' && pieza.dataset.lift === '0')
          if (!marcador.isConnected) fuera++
          if (vacio && marcador.isConnected) vaciosDentro++
          if (!vacio && !marcador.isConnected) llenosFuera++
        }
        return { vaciosDentro, llenosFuera, hayFuera: fuera > 0 }
      })
    const asentado = { vaciosDentro: 0, llenosFuera: 0, hayFuera: true }
    await expect.poll(reparto, { timeout: 15_000 }).toEqual(asentado)
    // Acercar y volver: en cada vista, fuera solo está lo que no muestra nada.
    await elegirZona(page, ZONA_GRANDE.name)
    // La comprobación ya se cumple antes de que la cámara se mueva: se le da tiempo para que mire la vista nueva.
    await page.waitForTimeout(1500)
    await expect.poll(reparto, { timeout: 15_000 }).toEqual(asentado)
    await elegirZona(page, null)
    await page.getByRole('button', { name: 'Volver a la vista de Zibatá' }).click()
    await page.waitForTimeout(1500)
    await expect.poll(reparto, { timeout: 15_000 }).toEqual(asentado)
  })
})
