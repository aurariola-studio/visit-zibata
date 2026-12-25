import { expect, type Page, test } from './base.ts'
import { openApp, waitForMap } from './helpers.ts'

/*
 * La regla de las ventanas flotantes (docs/CATALOGO.md, "Ventanas"): en un teléfono en vertical
 * ninguna pasa de tres cuartos del alto de la pantalla, para que el mapa siga a la vista por encima.
 * Se mide la caja de cada una, no lo que contiene.
 */
const TELEFONOS = [
  [320, 480],
  [320, 568],
  [320, 600],
  [360, 600],
  [360, 640],
  [392, 655],
  [390, 844],
] as const

/** Tres cuartos y un píxel de margen por el redondeo de la caja. */
const tope = (alto: number) => alto * 0.75 + 1

async function altoDe(page: Page, selector: string): Promise<number> {
  const caja = await page.locator(selector).first().boundingBox()
  expect(caja, `sin caja para ${selector}`).not.toBeNull()
  return caja?.height ?? 0
}

test.describe('Ventanas flotantes en teléfono', () => {
  test.beforeEach(() => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(test.info().project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
  })

  test('Acerca, Contacto y Privacidad no pasan de tres cuartos de la pantalla', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    for (const [width, height] of TELEFONOS) {
      await page.setViewportSize({ width, height })
      for (const ruta of ['info/acerca', 'info/sugerir', 'info/privacidad']) {
        await openApp(page, { path: ruta })
        await expect(page.getByRole('dialog')).toBeVisible()
        const alto = await altoDe(page, '[role="dialog"]')
        expect(alto, `${ruta} a ${width}×${height}`).toBeLessThanOrEqual(tope(height))
      }
    }
  })

  test('Tu Zibatá no pasa de tres cuartos de la pantalla en ninguna de sus hojas', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 392, height: 655 })
    await openApp(page)
    await waitForMap(page)
    await page.getByRole('button', { name: 'Tu Zibatá', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Tu Zibatá' })).toBeVisible()
    for (const [width, height] of TELEFONOS) {
      await page.setViewportSize({ width, height })
      for (const hoja of ['Sellos', 'Podio', 'Gustos', 'Lugares']) {
        await page.getByRole('tab', { name: hoja }).click()
        const alto = await altoDe(page, '[role="dialog"][aria-modal="true"]')
        expect(alto, `${hoja} a ${width}×${height}`).toBeLessThanOrEqual(tope(height))
      }
    }
  })

  test('el tutorial no pasa de tres cuartos de la pantalla y cada paso cabe sin desplazarse', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    for (const idioma of ['es', 'en'] as const) {
      const [siguiente, ultimo] =
        idioma === 'es' ? ['Siguiente', 'Empezar a explorar'] : ['Next', 'Start exploring']
      for (const [width, height] of TELEFONOS) {
        await page.setViewportSize({ width, height })
        await openApp(page, { path: idioma, onboarding: true })
        const boton = page.getByRole('button', { name: siguiente, exact: true })
        await expect(boton).toBeVisible()
        const alto = await altoDe(page, 'dialog[open]')
        expect(alto, `tutorial ${idioma} a ${width}×${height}`).toBeLessThanOrEqual(tope(height))
        // Los cinco pasos: ninguno se abre desplazado ni deja parte de la tarjeta fuera. Con la
        // tarjeta a tres cuartos, el más largo es el que decide si la miniatura cabe.
        for (let paso = 1; paso <= 5; paso++) {
          const sobra = await page.evaluate(() => {
            const tarjeta = document.querySelector('dialog[open]')?.firstElementChild
            return tarjeta ? tarjeta.scrollHeight - tarjeta.clientHeight : -1
          })
          expect(sobra, `tutorial ${idioma} ${width}×${height}, paso ${paso}`).toBeLessThanOrEqual(
            1,
          )
          if (paso < 5) await boton.click()
        }
        await expect(page.getByRole('button', { name: ultimo, exact: true })).toBeInViewport()
      }
    }
  })

  test('en horizontal y en escritorio la regla no aplica: la ventana sigue pudiendo usar la pantalla', async ({
    page,
  }) => {
    // 740×360 es un teléfono de lado: tres cuartos serían 270 px, sin sitio para la cabecera.
    await page.setViewportSize({ width: 740, height: 360 })
    await openApp(page, { path: 'info/privacidad' })
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await altoDe(page, '[role="dialog"]')).toBeGreaterThan(360 * 0.75)
    // Y en un escritorio la privacidad llena la pantalla como siempre.
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect.poll(() => altoDe(page, '[role="dialog"]')).toBeGreaterThan(800 * 0.75)
  })
})
