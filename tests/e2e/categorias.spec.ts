import { expect, test } from '@playwright/test'
import {
  CATEGORIA_B,
  CATEGORIA_EN_ZONA,
  CATEGORIA_GRANDE,
  dataset,
  elegirSectorEnLaZona,
  entrarAlSectorGrande,
  esc,
  openApp,
  panel,
  placesInCategory,
  RAIZ_DE_CATEGORIAS,
  SECTOR_GRANDE,
  SECTORES_EN_ZONA_GRANDE,
  VARIOS_SECTORES,
  waitForMap,
  ZONA_GRANDE,
} from './helpers.ts'

/*
 * Cada categoría es una página con su propia dirección (`/categoria/x`, `/en/category/x`), y sus
 * cápsulas son enlaces de verdad. Aquí se comprueba el comportamiento en el navegador; el HTML que se
 * sirve lo comprueban `seo-regresion.spec.ts` y `scripts/build/prerender.metadatos.test.ts`, y la
 * redirección de los enlaces antiguos, `worker/redireccion.test.ts` (`vite preview` no tiene Worker).
 */

const cápsulas = (page: import('@playwright/test').Page) =>
  page.getByRole('list', { name: 'Categorías' }).first()

test.describe('Páginas de categoría', () => {
  test('abrir la dirección de una categoría muestra sus locales con su cápsula elegida', async ({
    page,
  }) => {
    await openApp(page, { path: `categoria/${CATEGORIA_GRANDE.slug}` })
    const region = panel(page)
    await expect(region.getByRole('heading', { name: 'Resultados' })).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/es/categoria/${CATEGORIA_GRANDE.slug}$`))
    await expect(
      cápsulas(page).getByRole('link', { name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)}`) }),
    ).toHaveAttribute('aria-current', 'true')
    // Los locales que se ven son los de la categoría, no un recorte.
    await expect(
      page.getByText(`${placesInCategory(CATEGORIA_GRANDE.id)} resultados`).first(),
    ).toBeVisible()
  })

  test('la cápsula es un enlace con la dirección de su página, y elegirla filtra sin recargar', async ({
    page,
  }) => {
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await waitForMap(page)
    const grande = cápsulas(page).getByRole('link', {
      name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)}`),
    })
    await expect(grande).toHaveAttribute('href', new RegExp(`/categoria/${CATEGORIA_GRANDE.slug}$`))

    await page.evaluate(() => {
      ;(window as unknown as { __marca: string }).__marca = 'misma-carga'
    })
    await grande.click()
    await expect(page).toHaveURL(new RegExp(`/es/categoria/${CATEGORIA_GRANDE.slug}$`))
    // Sin recarga: la marca puesta en la página sigue ahí.
    expect(await page.evaluate(() => (window as unknown as { __marca?: string }).__marca)).toBe(
      'misma-carga',
    )
    await expect(grande).toHaveAttribute('aria-current', 'true')

    // Volver a pulsarla la quita, y la cápsula elegida apunta a la vista sin categoría: la portada o,
    // con varios sectores, el sector (quitar la categoría deja el sector, no sube de nivel).
    const sinCategoria = new RegExp(`/es${RAIZ_DE_CATEGORIAS ? `/${RAIZ_DE_CATEGORIAS}` : ''}$`)
    await expect(grande).toHaveAttribute('href', sinCategoria)
    await grande.click()
    await expect(page).toHaveURL(sinCategoria)
    if (VARIOS_SECTORES) {
      await expect(
        page.getByRole('link', { name: new RegExp(`^${esc(SECTOR_GRANDE?.label.es ?? '')}\\.`) }),
      ).toHaveAttribute('aria-current', 'true')
    } else {
      await expect(cápsulas(page).getByRole('link', { name: /^Todo/ })).toHaveAttribute(
        'aria-current',
        'true',
      )
    }
  })

  test('en pantalla angosta la cápsula del sector se queda en la flecha y el icono, sin perder su nombre accesible', async ({
    page,
  }) => {
    test.skip(!VARIOS_SECTORES || !SECTOR_GRANDE, 'Sin varios sectores no hay cápsula de sector')
    const nombre = SECTOR_GRANDE?.label.es ?? ''
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await waitForMap(page)
    // El nombre accesible ("Sector. Ver todos los sectores") es el mismo con el texto visible o sin él.
    const cabecera = page.getByRole('link', { name: new RegExp(`^${esc(nombre)}\\.`) }).first()
    await expect(cabecera).toBeVisible()
    const texto = cabecera.getByText(nombre, { exact: true })
    if ((page.viewportSize()?.width ?? 0) < 640) {
      await expect(texto).toBeHidden()
      // Solo la flecha y el icono: lo que cede ancho al carril de categorías.
      expect((await cabecera.boundingBox())?.width ?? Number.POSITIVE_INFINITY).toBeLessThan(88)
    } else {
      await expect(texto).toBeVisible()
    }
  })

  test('el carril se desvanece en línea recta, solo por el lado que tiene más y por los dos en medio', async ({
    page,
  }) => {
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await waitForMap(page)
    const carril = cápsulas(page).locator('xpath=..')
    const desborda = await carril.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    test.skip(!desborda, 'Con todas las cápsulas a la vista no hay nada que desvanecer')
    const mover = (fraccion: number) =>
      carril.evaluate((el, f) => {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) * f
      }, fraccion)

    // En el tope izquierdo no se apaga nada a ese lado; a la derecha, 36 px.
    await expect(carril).toHaveCSS('--desv-izq', '0px')
    await expect(carril).toHaveCSS('--desv-der', '36px')
    // En medio, los dos lados.
    await mover(0.5)
    await expect(carril).toHaveCSS('--desv-izq', '36px')
    await expect(carril).toHaveCSS('--desv-der', '36px')
    // En el tope derecho, solo a la izquierda.
    await mover(1)
    await expect(carril).toHaveCSS('--desv-izq', '36px')
    await expect(carril).toHaveCSS('--desv-der', '0px')
    // Y es un degradado recto: sin círculos, que dejaban un corte vertical donde se juntaban con el centro.
    const mascara = await carril.evaluate((el) => {
      const estilo = getComputedStyle(el)
      return estilo.maskImage || estilo.webkitMaskImage
    })
    expect(mascara).toContain('linear-gradient')
    expect(mascara).not.toContain('radial-gradient')
  })

  test('una cápsula elegida lejos del borde queda a la vista dentro del carril', async ({
    page,
  }) => {
    // La última del carril es la más lejana: con el carril en su principio quedaría fuera de la pantalla.
    // Con varios sectores, las categorías se ven dentro de un sector.
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    await waitForMap(page)
    const href = await cápsulas(page).getByRole('link').last().getAttribute('href')
    const slug = href?.split('/').pop()
    if (!slug) throw new Error('no hay una última categoría')

    await openApp(page, { path: `categoria/${slug}` })
    const elegida = cápsulas(page).locator('[aria-current="true"]')
    await expect(elegida).toBeVisible()
    const carril = cápsulas(page).locator('xpath=..')
    await expect
      .poll(async () => {
        const [a, b] = await Promise.all([elegida.boundingBox(), carril.boundingBox()])
        if (!a || !b) return false
        return a.x >= b.x && a.x + a.width <= b.x + b.width
      })
      .toBe(true)
  })

  test('cambiar de categoría no llena el historial: atrás no recorre las cápsulas', async ({
    page,
  }) => {
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    const antes = await page.evaluate(() => window.history.length)
    await cápsulas(page)
      .getByRole('link', { name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)}`) })
      .click()
    await expect(page).toHaveURL(new RegExp(`/es/categoria/${CATEGORIA_GRANDE.slug}$`))
    await cápsulas(page)
      .getByRole('link', { name: new RegExp(`^${esc(CATEGORIA_B.label)} `) })
      .click()
    await expect(page).toHaveURL(new RegExp(`/es/categoria/${CATEGORIA_B.slug}$`))
    expect(await page.evaluate(() => window.history.length)).toBe(antes)
  })

  test('un enlace antiguo con parámetro se lleva a la dirección de la categoría', async ({
    page,
  }) => {
    await openApp(page, { path: `?categoria=${CATEGORIA_GRANDE.slug}` })
    await expect(page).toHaveURL(new RegExp(`/es/categoria/${CATEGORIA_GRANDE.slug}$`))
    await expect(
      cápsulas(page).getByRole('link', { name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)}`) }),
    ).toHaveAttribute('aria-current', 'true')
  })

  test('en inglés tiene su propia ruta y sus propios nombres', async ({ page }) => {
    await openApp(page, { path: `en/category/${CATEGORIA_GRANDE.slugEn}` })
    await expect(page).toHaveURL(new RegExp(`/en/category/${CATEGORIA_GRANDE.slugEn}$`))
    await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible()
  })

  test('dentro de una zona la categoría sigue siendo un filtro de esa zona', async ({ page }) => {
    await openApp(page, { path: `zona/${ZONA_GRANDE.slug}` })
    // Una categoría que esa zona tiene de verdad: la de uno de sus locales.
    const categoria = CATEGORIA_EN_ZONA
    await elegirSectorEnLaZona(page, categoria.id)
    const enlace = cápsulas(page).getByRole('link', { name: new RegExp(esc(categoria.label)) })
    await expect(enlace).toHaveAttribute(
      'href',
      new RegExp(`/zona/${ZONA_GRANDE.slug}\\?categoria=${categoria.slug}$`),
    )
    await enlace.click()
    await expect(page).toHaveURL(
      new RegExp(`/es/zona/${ZONA_GRANDE.slug}\\?categoria=${categoria.slug}$`),
    )
  })

  test('una zona con varios sectores pregunta primero por el sector y no mezcla sus categorías', async ({
    page,
  }) => {
    test.skip(SECTORES_EN_ZONA_GRANDE.length < 2, 'la zona grande tiene un solo sector')
    const [primero, segundo] = SECTORES_EN_ZONA_GRANDE
    if (!primero || !segundo) return
    await openApp(page, { path: `zona/${ZONA_GRANDE.slug}` })
    const region = panel(page)
    await expect(region.getByRole('list', { name: 'Sectores' })).toBeVisible()
    await expect(region.getByRole('list', { name: 'Categorías' })).toHaveCount(0)

    await region
      .getByRole('list', { name: 'Sectores' })
      .getByRole('link', { name: new RegExp(`^${esc(primero.sector.label.es)}`) })
      .click()
    const categorias = region.getByRole('list', { name: 'Categorías' })
    await expect(categorias).toBeVisible()
    // Solo las del sector elegido: ninguna de las categorías del otro.
    for (const id of segundo.categorias) {
      const etiqueta = dataset.categories.find((categoria) => categoria.id === id)?.label.es ?? id
      await expect(
        categorias.getByRole('link', { name: new RegExp(`^${esc(etiqueta)}`) }),
      ).toHaveCount(0)
    }
  })

  test('con Ctrl el enlace no se intercepta: apunta a una página que existe', async ({ page }) => {
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    const grande = cápsulas(page).getByRole('link', {
      name: new RegExp(`^${esc(CATEGORIA_GRANDE.label)}`),
    })
    const href = await grande.getAttribute('href')
    expect(href).toMatch(new RegExp(`/categoria/${CATEGORIA_GRANDE.slug}$`))
    // Lo que importa es que la app no cancele el clic (el navegador abre la pestaña) y que el destino
    // exista. No se espera a la pestaña nueva: en CI a veces se queda en about:blank y la prueba dependía
    // de eso (falló en el despliegue de #59, en escritorio y tableta).
    await page.evaluate(() => {
      ;(window as unknown as { __clic: Promise<boolean> }).__clic = new Promise((resolve) => {
        window.addEventListener('click', (event) => resolve(event.defaultPrevented), { once: true })
      })
    })
    await grande.click({ modifiers: ['Control'] })
    const cancelado = await page.evaluate(
      () => (window as unknown as { __clic: Promise<boolean> }).__clic,
    )
    expect(cancelado).toBe(false)
    await expect(page).toHaveURL(
      new RegExp(`/es${RAIZ_DE_CATEGORIAS ? `/${RAIZ_DE_CATEGORIAS}` : ''}$`),
    )
    const respuesta = await page.request.get(new URL(href ?? '', page.url()).href)
    expect(respuesta.status()).toBe(200)
  })
})

test.describe('Sectores', () => {
  // Con un solo sector con locales la fila de sectores no existe: no hay otro sector a donde ir. Con
  // locales de un segundo sector aparece sola y el carril baja de nivel (ver docs/CATALOGO.md).
  test('con un solo sector con locales no hay fila de sectores, y las categorías siguen como siempre', async ({
    page,
  }) => {
    test.skip(VARIOS_SECTORES, 'El dato ya tiene más de un sector con locales.')
    await openApp(page)
    await waitForMap(page)
    await expect(cápsulas(page)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Sectores' })).toHaveCount(0)
  })

  test('entrar a un sector del final y salir de él empieza por la primera cápsula', async ({
    page,
  }) => {
    // El más a la derecha de los que tienen categorías de sobra: con pocas, la fila nueva no desborda y
    // el navegador la deja en 0 él solo, con el defecto o sin él.
    const destino = [...dataset.sectors]
      .reverse()
      .find(
        (sector) =>
          dataset.categories.filter(
            (categoria) => categoria.sectorId === sector.id && placesInCategory(categoria.id) > 0,
          ).length >= 5,
      )
    test.skip(!VARIOS_SECTORES || !destino, 'Sin un segundo nivel que desborde no hay qué probar.')
    await openApp(page)
    await waitForMap(page)
    const sectores = page.getByRole('list', { name: 'Sectores' })
    const medir = (lista: import('@playwright/test').Locator) =>
      lista.evaluate((el) => {
        const carril = el.parentElement as HTMLElement
        return {
          desplazado: carril.scrollLeft,
          desborda: carril.scrollWidth > carril.clientWidth + 1,
        }
      })
    const alFinal = (lista: import('@playwright/test').Locator) =>
      lista.evaluate((el) => {
        const carril = el.parentElement as HTMLElement
        carril.scrollLeft = carril.scrollWidth
      })

    await alFinal(sectores)
    await sectores
      .getByRole('link', { name: new RegExp(`^${esc(destino?.label.es ?? '')}`) })
      .click()
    await expect(cápsulas(page)).toBeVisible()
    test.skip(!(await medir(cápsulas(page))).desborda, 'En esta pantalla caben todas las cápsulas.')
    await expect.poll(async () => (await medir(cápsulas(page))).desplazado).toBe(0)

    await alFinal(cápsulas(page))
    // La cápsula del sector, fija a la izquierda, sube al nivel de los sectores.
    await page.locator('[data-cabecera] a[aria-current="true"]').first().click()
    await expect(sectores).toBeVisible()
    await expect.poll(async () => (await medir(sectores)).desplazado).toBe(0)
  })

  test('con varios sectores, la portada enseña los sectores y dentro de uno su cápsula queda fija', async ({
    page,
  }) => {
    test.skip(!VARIOS_SECTORES, 'Con un solo sector no hay nivel que bajar.')
    await openApp(page)
    await waitForMap(page)
    const sectores = page.getByRole('list', { name: 'Sectores' })
    await expect(sectores.getByRole('link')).not.toHaveCount(0)
    await expect(cápsulas(page)).toHaveCount(0)

    await entrarAlSectorGrande(page)
    await expect(cápsulas(page)).toBeVisible()
    // La cápsula del sector no es parte de la lista que se desplaza: se queda a la izquierda.
    const cabecera = page.getByRole('link', {
      name: new RegExp(`^${esc(SECTOR_GRANDE?.label.es ?? '')}\\.`),
    })
    await expect(cabecera).toHaveAttribute('aria-current', 'true')
    await expect(
      cápsulas(page).getByRole('link', {
        name: new RegExp(`^${esc(SECTOR_GRANDE?.label.es ?? '')}.`),
      }),
    ).toHaveCount(0)
    const antes = await cabecera.boundingBox()
    await cápsulas(page).evaluate((lista) => {
      const carril = lista.parentElement
      if (carril) carril.scrollLeft = carril.scrollWidth
    })
    const despues = await cabecera.boundingBox()
    expect(despues?.x).toBe(antes?.x)
  })
})
