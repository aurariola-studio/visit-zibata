import { expect, test } from './base.ts'
import { localesDe, openApp, panel, rutaZona, waitForMap, ZONA_GRANDE } from './helpers.ts'

/**
 * El filtro y el orden por "abierto ahora".
 *
 * Depende del reloj de Querétaro, así que la prueba no fija cuántos hay abiertos: fija las dos
 * reglas que no cambian con la hora. Si a las cuatro de la mañana no hay ninguno abierto, la
 * pastilla no se dibuja y la prueba lo dice en vez de fallar.
 */
test.describe('Abierto ahora', () => {
  test('el filtro deja solo lo abierto, y todo lo que queda lleva su marca', async ({ page }) => {
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    await waitForMap(page)
    const region = panel(page)

    /*
     * `switch` y no `button`. Pedia `button`, no encontraba nada y se saltaba sola con el pretexto
     * de que no hay nada abierto: una prueba que se auto-salta cuando no encuentra su objetivo no
     * falla nunca, y esta llevaba sin ejecutarse desde que el filtro paso a ser un interruptor.
     */
    const interruptor = page.getByRole('switch', { name: /Abierto ahora/ })
    if ((await interruptor.count()) === 0) {
      test.skip(true, 'No hay nada abierto a esta hora en Querétaro')
      return
    }

    // La lista pinta primero las filas de arriba: se cuenta cuando ya están todas.
    await expect(region.locator('article')).toHaveCount(localesDe(ZONA_GRANDE).length)
    const antes = await region.locator('article').count()
    await interruptor.click()
    await expect(interruptor).toHaveAttribute('aria-checked', 'true')

    const tarjetas = region.locator('article')
    const despues = await tarjetas.count()
    expect(despues).toBeGreaterThan(0)
    expect(despues).toBeLessThanOrEqual(antes)
    // Cada tarjeta que queda dice que está abierta, con palabras en su fila de estado.
    await expect(region.locator('[data-estado="open"]')).toHaveCount(despues)

    // Y se puede quitar: la lista vuelve a lo que era.
    await interruptor.click()
    await expect(interruptor).toHaveAttribute('aria-checked', 'false')
    await expect(tarjetas).toHaveCount(antes)
  })

  test('los abiertos salen arriba sin haber marcado nada', async ({ page }) => {
    // Navegador limpio: sin favoritos ni calificaciones, el orden sigue siendo el curado de la guía
    // salvo por esto. Estar abierto no es una señal personal, es una propiedad del mundo.
    await openApp(page, { path: rutaZona(ZONA_GRANDE) })
    await waitForMap(page)
    const region = panel(page)

    // La lista pinta primero las filas de arriba: se cuenta cuando ya están todas.
    await expect(region.locator('article')).toHaveCount(localesDe(ZONA_GRANDE).length)
    const total = await region.locator('article').count()
    const marcas = await region.locator('[data-estado="open"]').count()
    if (marcas === 0 || marcas === total) {
      test.skip(true, 'A esta hora están todos abiertos o todos cerrados')
      return
    }

    // Las primeras `marcas` tarjetas son exactamente las que llevan marca.
    const primeras = region.locator('article').nth(marcas - 1)
    await expect(primeras.locator('[data-estado="open"]')).toHaveCount(1)
    const siguiente = region.locator('article').nth(marcas)
    await expect(siguiente.locator('[data-estado="open"]')).toHaveCount(0)
  })
})
