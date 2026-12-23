import { CATEGORIAS_DE_CLASE } from '../../src/data/puntos.ts'
import { expect, test } from './base.ts'
import {
  CATEGORIA_EN_ZONA,
  CATEGORIA_GRANDE,
  dataset,
  elegirZona,
  esc,
  openApp,
  panel,
  RAIZ_DE_CATEGORIAS,
  rutaZona,
  waitForMap,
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
    await elegirZona(page, 'Parques')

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

  test('la lista ofrece los tipos, cada uno abre sus lugares y se recorre con el teclado', async ({
    page,
  }) => {
    await openApp(page)
    const boton = page.getByRole('button', { name: 'Filtrar por zona' })
    await boton.click()
    const lista = page.getByRole('listbox')
    await expect(lista.getByRole('option')).toHaveText([
      'Toda Zibatá',
      'Plazas',
      'Parques',
      'Escuelas',
      'Deporte',
      'Súper',
      'Bancos',
      'Comunidad',
    ])
    // Cabe entera: sin desplazamiento.
    expect(await lista.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true)

    // Flecha abajo y a la derecha: entra en Plazas, con sus zonas en orden alfabético.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await expect(lista).toHaveAccessibleName('Plazas')
    const plazas = dataset.plazas
      .filter((plaza) => plaza.active && !plaza.tipo && plaza.clase === 'plaza')
      .map((plaza) => plaza.name)
      .sort((a, b) => a.localeCompare(b, 'es'))
    await expect(lista.getByRole('option')).toHaveText(['Plazas', 'Todas las plazas', ...plazas])

    // Escape regresa un nivel sin cerrar, y desde ahí se vuelve a entrar con Enter.
    await page.keyboard.press('Escape')
    await expect(lista).toHaveAccessibleName('Filtrar por zona')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/clase=plaza/)
    await expect(boton).toHaveText('Plazas')
  })

  test('un lugar de la lista se elige igual que al tocar su marcador', async ({ page }) => {
    const parque = dataset.places.find((lugar) => lugar.plazaId === parques[0]?.id)
    if (!parque) throw new Error('sin parques')
    await openApp(page)
    const boton = page.getByRole('button', { name: 'Filtrar por zona' })
    await boton.click()
    await page.getByRole('option', { name: 'Plazas, Ver lista' }).click()
    await page.getByRole('option', { name: ZONA_GRANDE.name, exact: true }).click()
    await expect(page).toHaveURL(/\/es\/plaza\//)
    await expect(boton).toHaveText(ZONA_GRANDE.name)

    await boton.click()
    await page.getByRole('option', { name: 'Parques, Ver lista' }).click()
    await page.getByRole('option', { name: parque.name, exact: true }).click()
    await expect(page).toHaveURL(/\/es\/lugar\//)
  })

  test('en un teléfono chico, el segundo renglón le quita sitio al mapa y no a la hoja', async ({
    page,
  }) => {
    const zonas = dataset.plazas
      .filter((plaza) => plaza.active && !plaza.tipo)
      .sort((a, b) => a.name.length - b.name.length)
    const [corta, larga] = [zonas[0], zonas.at(-1)]
    if (!corta || !larga) throw new Error('sin zonas')
    await page.setViewportSize({ width: 320, height: 568 })
    const alto = async () => Math.round((await panel(page).boundingBox())?.height ?? 0)
    const abrirZona = async (zona: typeof corta) => {
      await openApp(page, { path: rutaZona(zona) })
      await waitForMap(page)
      // La hoja se ajusta cuando ya midió la barra.
      await page.waitForTimeout(1000)
    }
    await abrirZona(corta)
    const conNombreCorto = await alto()
    await abrirZona(larga)
    await expect.poll(alto).toBe(conNombreCorto)
  })

  test('en un teléfono el nombre se lee entero, y lo demás baja de renglón solo si no cabe', async ({
    page,
  }) => {
    // Un miércoles a mediodía. De noche no hay nada abierto en la zona y el interruptor no sale.
    await page.clock.setFixedTime(new Date('2026-12-16T13:00:00-06:00'))
    // La cápsula puede decir una zona, el negocio de un punto o el de un pin propio dentro de una zona.
    const giros = new Set(
      dataset.categories
        .filter((categoria) => Object.values(CATEGORIAS_DE_CLASE).flat().includes(categoria.id))
        .flatMap((categoria) => categoria.giros.map((giro) => giro.id)),
    )
    const nombres = [
      ...dataset.plazas
        .filter((plaza) => plaza.active)
        .map((plaza) =>
          plaza.tipo
            ? (dataset.places.find((lugar) => lugar.plazaId === plaza.id)?.name ?? plaza.name)
            : plaza.name,
        ),
      ...dataset.places
        .filter((l) => l.active && l.location && l.giros.some((giro) => giros.has(giro)))
        .map((lugar) => lugar.name),
    ]
    const larga = dataset.plazas
      .filter((plaza) => plaza.active && !plaza.tipo)
      .sort((a, b) => b.name.length - a.name.length)[0]
    if (!larga) throw new Error('sin zonas')
    const boton = page.getByRole('button', { name: 'Filtrar por zona' })
    const interruptor = page.getByRole('switch').first()
    const limpiar = page.getByRole('button', { name: 'Limpiar filtros' }).first()
    const desnivel = (piezas: (typeof boton)[]) => async () => {
      const centros = await Promise.all(
        piezas.map(async (pieza) => {
          const caja = await pieza.boundingBox()
          return caja ? caja.y + caja.height / 2 : Number.NaN
        }),
      )
      return Math.max(...centros) - Math.min(...centros)
    }
    const todo = desnivel([boton, interruptor, limpiar])
    for (const ancho of [320, 375]) {
      await page.setViewportSize({ width: ancho, height: 700 })
      await openApp(page, { path: `categoria/${CATEGORIA_EN_ZONA.slug}` })
      await expect.poll(todo, { message: `sin lugar, ${ancho} px` }).toBeLessThanOrEqual(1)
      await elegirZona(page, 'Súper')
      await expect
        .poll(todo, { message: `con un nombre corto, ${ancho} px` })
        .toBeLessThanOrEqual(1)

      await elegirZona(page, larga.name)
      // El interruptor y limpiar siguen juntos, en el renglón de abajo y alineados con la cápsula.
      await expect.poll(desnivel([interruptor, limpiar])).toBeLessThanOrEqual(1)
      await expect
        .poll(async () => {
          const [arriba, abajo] = [await boton.boundingBox(), await interruptor.boundingBox()]
          if (!arriba || !abajo) return false
          return abajo.y >= arriba.y + arriba.height && Math.abs(abajo.x - arriba.x) <= 8
        })
        .toBe(true)
      // Ningún nombre de la guía sale recortado ni partido en dos renglones.
      const mal = await boton.evaluate((pieza, todos) => {
        const texto = pieza.querySelector('[class*="valor"]') as HTMLElement
        const antes = texto.textContent
        const fallan = todos.filter((nombre) => {
          texto.textContent = nombre
          const alto = Number.parseFloat(getComputedStyle(texto).fontSize) * 2
          return texto.scrollWidth > texto.clientWidth + 1 || texto.offsetHeight >= alto
        })
        texto.textContent = antes
        return fallan
      }, nombres)
      expect(mal, `a ${ancho} px`).toEqual([])
    }
  })
})
