import { expect, test } from './base.ts'
import {
  inactivePlazas,
  isMobile,
  LOCAL,
  openApp,
  panel,
  rutaZona,
  ZONA_GRANDE,
} from './helpers.ts'

test.describe('Teclado, enlaces y favoritos', () => {
  test('el primer Tab ofrece "Ir al buscador" y lleva el foco al campo de búsqueda', async ({
    page,
  }) => {
    test.skip(isMobile(page), 'Navegación con teclado físico')
    await openApp(page)
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
    await page.keyboard.press('Tab')
    const skip = page.getByRole('button', { name: 'Ir al buscador' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeFocused()
  })

  test('Escape cierra el tutorial y no vuelve a aparecer en la sesión', async ({ page }) => {
    await openApp(page, { onboarding: true })
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('zibata:onboarding-visto')))
      .toBe('1')
    await page.reload()
    await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('Escape cierra la ficha y después el panel de la plaza', async ({ page }) => {
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: LOCAL.name })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/es/${rutaZona(ZONA_GRANDE)}$`))
    await page.keyboard.press('Escape')
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeHidden()
    await expect(page).toHaveURL(/\/es$/)
  })

  test('Escape en el buscador borra el texto sin cerrar la plaza abierta', async ({ page }) => {
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeVisible()
    const search = page.getByRole('searchbox', { name: 'Buscar lugares' })
    await search.fill('pizza')
    await search.press('Escape')
    await expect(search).toHaveValue('')
    await expect(region.getByRole('heading', { level: 2, name: ZONA_GRANDE.name })).toBeVisible()
  })

  /*
   * Desde que el enrutado salió del hash, un enlace a un registro no publicado lo rechaza el
   * servidor: solo existe archivo para lo que está en la guía. Antes la aplicación cargaba y
   * avisaba; ahora ni siquiera arranca, que es lo correcto para un buscador y lo que se decidió
   * (una 404 propia en vez de llevar a la portada). El aviso interno sigue en el código como red
   * de seguridad por si alguna vez se sirve una página que el dato ya no respalda.
   */
  for (const path of [
    'es/lugar/no-existe',
    `es/zona/${inactivePlazas()[0]?.slug ?? 'zona-sin-publicar'}`,
    'esto-no-existe',
  ]) {
    test(`un enlace a un registro no publicado responde 404 propio (${path})`, async ({ page }) => {
      const response = await page.goto(`./${path}`)
      expect(response?.status()).toBe(404)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta página no existe')
      // La 404 no debe indexarse, y tiene que llevar de vuelta a la guía.
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
      await page.getByRole('link', { name: 'Ir a la guía' }).click()
      await expect(page.getByRole('searchbox', { name: 'Buscar lugares' })).toBeVisible()
    })
  }

  test('el contador de favoritos ignora identificadores que ya no están en la guía', async ({
    page,
  }) => {
    await page.addInitScript(
      (ids) => window.localStorage.setItem('zibata:favoritos', JSON.stringify(ids)),
      [LOCAL.id, 'lugar-cerrado-hace-tiempo', 'otro-inexistente'],
    )
    await openApp(page)
    // La cuenta va en el nombre del control: el interruptor quedo desnudo y la cifra, al lado.
    const interruptor = page.getByRole('switch', { name: 'Favoritos, 1' })
    await interruptor.click()
    if (isMobile(page)) {
      await expect(panel(page).getByRole('link', { name: /^Ver detalles de/ })).toHaveCount(1)
    } else {
      await expect(
        panel(page).getByRole('link', { name: `Ver detalles de ${LOCAL.name}` }),
      ).toBeVisible()
    }
  })

  test('una sola región viva anuncia el número de resultados', async ({ page }) => {
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    await page.getByRole('searchbox', { name: 'Buscar lugares' }).fill('pizza')
    // El aviso de marcas (Deshacer) es otra región, siempre montada y vacía: aquí solo cuenta la de resultados.
    const live = page.locator('[aria-live]:not([data-abierto])')
    await expect(live).toHaveCount(1)
    await expect(live).toHaveText(/^\d+ resultados?$/)
  })
})
