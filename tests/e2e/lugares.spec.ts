import { expect, test } from './base.ts'
import {
  CATEGORIA_EN_ZONA,
  CATEGORIA_GRANDE,
  dataset,
  elegirZona,
  esc,
  openApp,
  RAIZ_DE_CATEGORIAS,
  rutaZona,
  ZONA_GRANDE,
} from './helpers.ts'

/** Los parques activos de los datos: puntos con un solo local, sin nombrar ninguno. */
const parques = dataset.plazas.filter((plaza) => plaza.active && plaza.clase === 'parque')

test.describe('Selector de lugares por clase', () => {
  test('con un tipo elegido solo se ofrecen las categorías que ese tipo tiene', async ({
    page,
  }) => {
    const enLaGrande = new RegExp(`^${esc(CATEGORIA_GRANDE.label)} `)
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await expect(page.getByRole('link', { name: enLaGrande }).first()).toBeVisible()

    await elegirZona(page, 'Parques')
    await expect(page).toHaveURL(/clase=parque/)
    await expect(page.getByRole('link', { name: enLaGrande })).toHaveCount(0)
  })

  test('al cambiar de tipo, la categoría elegida que el tipo no tiene se suelta', async ({
    page,
  }) => {
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await page
      .getByRole('list', { name: 'Categorías' })
      .first()
      .getByRole('link', { name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)} `) })
      .click()
    await expect(page).toHaveURL(new RegExp(`/categoria/${CATEGORIA_GRANDE.slug}`))

    await elegirZona(page, 'Parques')
    await expect(page).toHaveURL(/clase=parque/)
    await expect(page).not.toHaveURL(/categoria/)
    await expect(page.getByText('Sin resultados')).toHaveCount(0)
  })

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
    await expect(page).toHaveURL(new RegExp(`/es/${rutaZona(ZONA_GRANDE)}$`))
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
      'Supermercado y Conveniencia',
      'Bancos y Cajeros',
    ])
    // Cabe entera: sin desplazamiento.
    expect(await lista.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Filtrar por zona' })).toHaveText('Plazas')
  })

  test('en un teléfono la cápsula, el interruptor y limpiar van en un solo renglón', async ({
    page,
  }) => {
    // Con la cápsula tan ancha como su opción más larga, el interruptor se caía al renglón de abajo.
    const larga = dataset.plazas
      .filter((plaza) => plaza.active && !plaza.tipo)
      .sort((a, b) => b.name.length - a.name.length)[0]
    if (!larga) throw new Error('sin zonas')
    const piezas = [
      page.getByRole('button', { name: 'Filtrar por zona' }),
      page.getByRole('switch').first(),
      page.getByRole('button', { name: 'Limpiar filtros' }).first(),
    ]
    const desnivel = async () => {
      const centros = await Promise.all(
        piezas.map(async (pieza) => {
          const caja = await pieza.boundingBox()
          return caja ? caja.y + caja.height / 2 : Number.NaN
        }),
      )
      return Math.max(...centros) - Math.min(...centros)
    }
    for (const ancho of [320, 375]) {
      await page.setViewportSize({ width: ancho, height: 700 })
      await openApp(page, { path: `categoria/${CATEGORIA_EN_ZONA.slug}` })
      await expect.poll(desnivel, { message: `sin lugar, ${ancho} px` }).toBeLessThanOrEqual(1)
      await elegirZona(page, 'Supermercado y Conveniencia')
      await expect.poll(desnivel, { message: `con un tipo, ${ancho} px` }).toBeLessThanOrEqual(1)
      await elegirZona(page, larga.name)
      await expect.poll(desnivel, { message: `con una zona, ${ancho} px` }).toBeLessThanOrEqual(1)
    }
  })
})
