import { expect, type Page, test } from './base.ts'
import { LOCAL, openApp, panel, waitForSheet } from './helpers.ts'

/** Sin Visitado las estrellas no se pueden poner (ver marcas.ts): se siembra una visita antes de abrir la ficha. */
const conVisita = (page: Page) =>
  page.addInitScript(
    (id) => window.localStorage.setItem('zibata:visitas', JSON.stringify({ [id]: ['2026-10-01'] })),
    LOCAL.id,
  )

test.describe('Calificación en la ficha', () => {
  test('arrastrar el dedo sobre las estrellas pone la nota donde se suelta', async ({
    page,
    browserName,
  }, testInfo) => {
    test.skip(
      browserName !== 'chromium' || !testInfo.project.use.hasTouch,
      'El toque real con arrastre solo se puede mandar a Chromium táctil',
    )
    await conVisita(page)
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    await waitForSheet(page)
    const rating = panel(page).locator('[class*="_rating_"]')
    const nota = rating.locator('p')
    await expect(nota).toContainText('Califica este lugar')
    await rating.scrollIntoViewIfNeeded()
    const centro = async (valor: number) => {
      const caja = await rating.locator(`[data-value="${valor}"]`).boundingBox()
      if (!caja) throw new Error(`sin la zona de ${valor}`)
      return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 }
    }
    const cdp = await page.context().newCDPSession(page)
    type Punto = { x: number; y: number }
    const recorrer = async (inicio: Punto, ...puntos: Punto[]) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [inicio] })
      let desde = inicio
      for (const hasta of puntos) {
        for (let paso = 1; paso <= 8; paso++) {
          const x = desde.x + ((hasta.x - desde.x) * paso) / 8
          const y = desde.y + ((hasta.y - desde.y) * paso) / 8
          // Al ritmo de un dedo: de golpe, Chromium lo toma como un latigazo y se come el toque siguiente.
          await page.waitForTimeout(30)
          // Un dedo no va recto: baja unos píxeles por el camino.
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x, y: y + paso / 2 }],
          })
        }
        desde = hasta
      }
      await page.waitForTimeout(120)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const arrastrar = async (de: number, a: number) => recorrer(await centro(de), await centro(a))
    // De lado primero, para que el gesto sea de las estrellas, y luego hacia arriba hasta salirse.
    const arrastrarFuera = async (de: number, a: number) => {
      const fin = await centro(a)
      await recorrer(await centro(de), fin, { x: fin.x, y: fin.y - 90 })
    }

    await arrastrar(1, 4)
    await expect(nota).toHaveText('Calificado con 4 estrellas')
    await arrastrar(4, 1.5)
    await expect(nota).toHaveText('Calificado con 1,5 estrellas')
    // Ir y volver hasta la nota puesta no la quita: eso es de un toque.
    await arrastrar(3, 1.5)
    await expect(nota).toHaveText('Calificado con 1,5 estrellas')

    // Soltar fuera de las estrellas quita la nota que había.
    await arrastrarFuera(3, 1)
    await expect(nota).toHaveText('Califica este lugar')
    // Sin nota puesta, arrastrar y soltar fuera no pone ninguna.
    await arrastrarFuera(1, 4)
    await expect(nota).toHaveText('Califica este lugar')

    // Un toque sigue poniendo la nota, y tocar la puesta la quita.
    await rating.locator('[data-value="3"]').tap()
    await expect(nota).toHaveText('Calificado con 3 estrellas')
    await rating.locator('[data-value="3"]').tap()
    await expect(nota).toHaveText('Califica este lugar')
  })

  test('arrastrar con el ratón pone la nota donde se suelta, y el clic sigue poniendo y quitando', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'El ratón es del escritorio')
    await conVisita(page)
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    await waitForSheet(page)
    const rating = panel(page).locator('[class*="_rating_"]')
    const nota = rating.locator('p')
    await expect(nota).toContainText('Califica este lugar')
    await rating.scrollIntoViewIfNeeded()
    const centro = async (valor: number) => {
      const caja = await rating.locator(`[data-value="${valor}"]`).boundingBox()
      if (!caja) throw new Error(`sin la zona de ${valor}`)
      return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 }
    }
    const [desde, hasta] = [await centro(1), await centro(4)]
    await page.mouse.move(desde.x, desde.y)
    await page.mouse.down()
    await page.mouse.move(hasta.x, hasta.y, { steps: 8 })
    await page.mouse.up()
    await page.mouse.move(0, 0)
    await expect(nota).toHaveText('Calificado con 4 estrellas')

    // Salirse bien por la derecha vacía las estrellas, y soltar ahí quita la nota.
    const ultima = await centro(5)
    await page.mouse.move(desde.x, desde.y)
    await page.mouse.down()
    await page.mouse.move(ultima.x + 60, ultima.y, { steps: 8 })
    await expect(nota).toHaveText('Califica este lugar')
    await page.mouse.up()
    await page.mouse.move(0, 0)
    await expect(nota).toHaveText('Califica este lugar')

    for (const esperado of ['Calificado con 2 estrellas', 'Califica este lugar']) {
      await rating.locator('[data-value="2"]').click()
      await page.mouse.move(0, 0)
      await expect(nota).toHaveText(esperado)
    }
  })

  test('las estrellas y su texto caben en una fila en todos los anchos', async ({
    page,
  }, testInfo) => {
    test.skip(
      !['desktop', 'webkit-iphone'].includes(testInfo.project.name),
      'La matriz se recorre una vez por motor, no por dispositivo',
    )
    /*
     * La ficha se abre una vez y lo que cambia es la ventana, como en la matriz de Tu Zibatá: las
     * reglas que deciden la fila son de la ventana y el navegador las vuelve a aplicar al redimensionar.
     */
    await page.setViewportSize({ width: 320, height: 568 })
    await conVisita(page)
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    await waitForSheet(page)
    const ficha = panel(page)
    const rating = ficha.locator('[class*="_rating_"]')
    const nota = rating.locator('p')
    // El bloque de la nota se pinta con la ficha; se espera antes de medir.
    await expect(rating.locator('fieldset')).toBeVisible()
    await expect(nota).toContainText('Califica este lugar')

    /**
     * Lo que hay que mirar, leído del propio bloque y no de todo el documento. Desde el 2026-12-24 las
     * estrellas viven dentro de la fila Visitado y la nota va debajo de ellas, a la derecha: lo que se
     * exige es que las cinco queden en un solo renglón, sin encogerse, y que el texto quepa en uno.
     */
    const medir = () =>
      rating.evaluate((bloque) => {
        const nota = bloque.querySelector('p')
        const escala = bloque.querySelector('fieldset')
        const estrellas = [...(escala?.querySelectorAll('span[class*="_star_"]') ?? [])]
        const estrella = estrellas[0]
        if (!nota || !escala || !estrella) return null
        const n = nota.getBoundingClientRect()
        return {
          fila: estrellas.every(
            (otra) =>
              Math.abs(otra.getBoundingClientRect().top - estrella.getBoundingClientRect().top) < 2,
          ),
          alto: Math.round(n.height),
          estrella: Math.round(estrella.getBoundingClientRect().width),
          notaDentro: n.right <= document.documentElement.clientWidth + 1,
          textoDentro: nota.scrollWidth <= nota.clientWidth + 1,
          pagina: document.documentElement.scrollWidth - window.innerWidth,
        }
      })

    /** El panel cambia de sitio al cruzar el punto de escritorio y anima su ancho: se espera a que se quede quieto tres lecturas seguidas. */
    const anchoEstable = async () => {
      let previo = -1
      let iguales = 0
      for (let intento = 0; intento < 40; intento++) {
        const ancho = await rating.evaluate((bloque) =>
          Math.round(bloque.getBoundingClientRect().width),
        )
        if (ancho > 0 && ancho === previo) {
          iguales += 1
          if (iguales >= 3) return
        } else {
          iguales = 0
        }
        previo = ancho
        await page.waitForTimeout(100)
      }
    }

    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1280, 900],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height })
      await anchoEstable()
      const medidas = await medir()
      expect(medidas, `sin medidas en ${width}×${height}`).not.toBeNull()
      expect(medidas?.fila, `${width}×${height}: las estrellas se parten en dos renglones`).toBe(
        true,
      )
      // Las estrellas no se encogen para caber en la fila: ni a 320 px bajan de lo que tenían (24 px).
      expect(medidas?.estrella, `${width}×${height}: la estrella se encoge`).toBeGreaterThanOrEqual(
        24,
      )
      // La nota escrita ya no se ve (solo la lee el lector de pantalla): no ocupa sitio en la fila.
      expect(medidas?.alto, `${width}×${height}: la nota ocupa sitio`).toBeLessThanOrEqual(1)
      expect(medidas?.pagina, `${width}×${height}: desborde horizontal`).toBeLessThanOrEqual(0)

      /*
       * El estado de la vista previa cambia el texto a su versión más larga ("Calificar con 5
       * estrellas"). Se provoca con el foco en el radio, que es lo mismo que hace el teclado, sin
       * depender de coordenadas: el puntero sobre un bloque que se repinta era la fuente de las
       * intermitencias.
       */
      await ficha.getByRole('radio', { name: /con 5 estrellas$/ }).focus()
      await expect(nota).toContainText('Calificar con')
      const conVista = await medir()
      expect(conVista?.fila, `${width}×${height}: la vista previa parte las estrellas`).toBe(true)
      expect(conVista?.estrella, `${width}×${height}: la estrella cambia al cambiar el texto`).toBe(
        medidas?.estrella,
      )

      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await expect(nota).toContainText('Califica este lugar')
    }
  })
})
