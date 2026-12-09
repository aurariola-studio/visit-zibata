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
    await page.getByRole('option', { name: 'Todos los parques', exact: true }).click()

    await expect(page).toHaveURL(/\/es\?clase=parque$/)
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText(
      'Todos los parques',
    )
    await expect(
      page.getByText(`${parques.length} resultados`, { exact: true }).first(),
    ).toBeVisible()

    // Un enlace compartido o una recarga conserva la clase.
    await page.reload()
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText(
      'Todos los parques',
    )

    await page.getByRole('button', { name: 'Limpiar filtros' }).first().click()
    await expect(page).toHaveURL(/\/es\/?$/)
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Toda Zibatá')
  })

  test('elegir una zona suelta la clase, y un comercio usa su categoría de siempre', async ({
    page,
  }) => {
    await openApp(page)
    await elegirZona(page, 'Todos los parques')
    await expect(page).toHaveURL(/clase=parque/)

    await elegirZona(page, ZONA_GRANDE.name)
    await expect(page).not.toHaveURL(/clase=/)
    await expect(page).toHaveURL(/\/es\/zona\//)

    await elegirZona(page, 'Supermercados')
    await expect(page).toHaveURL(/\/es\/categoria\/supermercados$/)
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Supermercados')

    await elegirZona(page, null)
    await expect(page).toHaveURL(/\/es\/?$/)
  })

  test('la lista agrupa con encabezados que el teclado salta', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Filtrar por zona' }).click()
    const lista = page.getByRole('listbox', { name: 'Filtrar por zona' })
    for (const grupo of ['Plazas', 'Parques', 'Escuelas', 'Deporte', 'Comercios'])
      await expect(lista.getByText(grupo, { exact: true })).toBeVisible()
    // Los encabezados no son opciones.
    await expect(lista.getByRole('option', { name: 'Parques', exact: true })).toHaveCount(0)
    // De "Toda Zibatá" a la opción siguiente: el encabezado de Plazas no cuenta como parada.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText(
      'Todas las plazas',
    )
  })

  test('elegir un parque abre su negocio', async ({ page }) => {
    const parque = parques[0]
    if (!parque) throw new Error('sin parques')
    const local = dataset.places.find((place) => place.plazaId === parque.id)
    if (!local) throw new Error('un parque sin local')
    await openApp(page)
    await elegirZona(page, local.name)
    await expect(page).toHaveURL(new RegExp(`/es/lugar/${local.slug}$`))
  })
})
