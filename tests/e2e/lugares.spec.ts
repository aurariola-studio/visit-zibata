import { expect, test } from './base.ts'
import { dataset, elegirZona, openApp, ZONA_GRANDE } from './helpers.ts'

/** Los parques activos de los datos: puntos con un solo local, sin nombrar ninguno. */
const parques = dataset.plazas.filter((plaza) => plaza.active && plaza.clase === 'parque')

test.describe('Selector de lugares por clase', () => {
  test('elegir una clase entera la pone en la dirección, lista sus locales y se puede quitar', async ({
    page,
  }) => {
    expect(parques.length).toBeGreaterThan(0)
    await openApp(page)
    await page.getByRole('button', { name: 'Filtrar por zona' }).click()
    await page.getByRole('option', { name: 'Parques', exact: true }).click()

    await expect(page).toHaveURL(/\/es\?clase=parque$/)
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Parques')
    await expect(
      page.getByText(`${parques.length} resultados`, { exact: true }).first(),
    ).toBeVisible()

    // Un enlace compartido o una recarga conserva la clase.
    await page.reload()
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Parques')

    await page.getByRole('button', { name: 'Limpiar filtros' }).first().click()
    await expect(page).toHaveURL(/\/es\/?$/)
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Toda Zibatá')
  })

  test('elegir una zona suelta la clase, y "Toda Zibatá" lo quita todo', async ({ page }) => {
    await openApp(page)
    await elegirZona(page, 'Parques')
    await expect(page).toHaveURL(/clase=parque/)

    await elegirZona(page, ZONA_GRANDE.name)
    await expect(page).not.toHaveURL(/clase=/)
    await expect(page).toHaveURL(/\/es\/zona\//)
    // Una zona elegida en el mapa no está en la lista: la cápsula lleva su nombre.
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText(
      ZONA_GRANDE.name,
    )

    await elegirZona(page, null)
    await expect(page).toHaveURL(/\/es\/?$/)
  })

  test('la lista solo ofrece tipos de lugar y se recorre con el teclado', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Filtrar por zona' }).click()
    const lista = page.getByRole('listbox', { name: 'Filtrar por zona' })
    await expect(lista.getByRole('option')).toHaveText([
      'Toda Zibatá',
      'Plazas',
      'Parques',
      'Escuelas',
      'Deporte',
    ])
    // Cabe entera: sin desplazamiento.
    expect(await lista.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Plazas')
  })
})
