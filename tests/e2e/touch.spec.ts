import { expect, test } from './base.ts'
import {
  LOCAL_B,
  openApp,
  panel,
  plazaMarker,
  RAIZ_DE_CATEGORIAS,
  waitForMap,
  waitForSheet,
  ZONA_B,
} from './helpers.ts'

// Solo en proyectos con pantalla táctil (teléfono Android, iPhone con WebKit y tableta).
test.describe('Interacción táctil @mapa', () => {
  test.beforeEach(({ page }, testInfo) => {
    test.skip(!testInfo.project.use.hasTouch, 'Requiere pantalla táctil emulada')
    void page
  })

  test('tocar un marcador abre la plaza y tocar una tarjeta abre la ficha', async ({ page }) => {
    await openApp(page)
    await waitForMap(page)
    const marker = await plazaMarker(page, ZONA_B.name)
    await marker.tap()
    const region = panel(page)
    await expect(region.getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
    await region.getByRole('link', { name: `Ver detalles de ${LOCAL_B.name}` }).tap()
    await expect(region.getByRole('heading', { level: 2, name: LOCAL_B.name })).toBeVisible()
    await region.getByRole('button', { name: `Volver a ${ZONA_B.name}` }).tap()
    await expect(region.getByRole('heading', { level: 2, name: ZONA_B.name })).toBeVisible()
  })

  test('las pastillas de categoría y el buscador responden al tacto', async ({ page }) => {
    // Con varios sectores las categorías están dentro de uno: se entra por su dirección.
    await openApp(page, { path: RAIZ_DE_CATEGORIAS })
    const categories = page.getByRole('list', { name: 'Categorías' }).first()
    await categories.getByRole('link', { name: /Postres/ }).tap()
    await expect(categories.getByRole('link', { name: /Postres/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    const search = page.getByRole('searchbox', { name: 'Buscar lugares' })
    await search.tap()
    await expect(search).toBeFocused()
    await search.fill('helado')
    await expect(
      panel(page)
        .getByRole('link', { name: /^Ver detalles de/ })
        .first(),
    ).toBeVisible()
  })

  test('arrastrar la hoja inferior hacia arriba la expande', async ({ page, browserName }) => {
    const viewport = page.viewportSize()
    test.skip(
      (viewport?.width ?? 1440) >= 900,
      'La hoja inferior solo existe en pantallas estrechas',
    )
    // Playwright solo puede inyectar gestos táctiles de arrastre en Chromium (CDP). En WebKit se
    // comprueban toques (tap), no arrastres: limitación documentada en docs/TESTING.md.
    test.skip(browserName !== 'chromium', 'Arrastre táctil solo emulable en Chromium')
    await openApp(page)
    await waitForMap(page)
    const handle = page.getByRole('button', { name: 'Ampliar panel' })
    await expect(handle).toBeInViewport()
    await waitForSheet(page)
    const box = await handle.boundingBox()
    if (!box) throw new Error('Sin asa de la hoja')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const client = await page.context().newCDPSession(page)
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    // Arrastre largo (560 px): pasa del punto medio entre hoja colapsada y expandida, así que la hoja se
    // abre por posición y no depende de la velocidad del gesto, que con la máquina cargada baja del umbral.
    for (let step = 1; step <= 14; step++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - step * 40 }],
      })
      await page.waitForTimeout(16)
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByRole('button', { name: 'Reducir panel' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  test('un toque en una opción de la lista de zonas la elige y cierra la lista', async ({
    page,
  }) => {
    await openApp(page)
    await waitForMap(page)
    const boton = page.getByRole('button', { name: 'Filtrar por zona' })
    await boton.tap()
    const lista = page.getByRole('listbox')
    await expect(lista).toBeVisible()
    await lista.getByRole('option', { name: 'Parques' }).tap()
    await lista.getByRole('option', { name: 'Todos los parques' }).tap()
    await expect(lista).toBeHidden()
    await expect(boton).toHaveText('Parques')
  })

  test('deslizar el dedo sobre una opción de la lista no la elige ni cierra la lista', async ({
    page,
    browserName,
  }) => {
    // Arrastre táctil solo emulable en Chromium (CDP), como arriba.
    test.skip(browserName !== 'chromium', 'Arrastre táctil solo emulable en Chromium')
    await openApp(page)
    await waitForMap(page)
    const boton = page.getByRole('button', { name: 'Filtrar por zona' })
    const antes = await boton.innerText()
    await boton.tap()
    const lista = page.getByRole('listbox')
    await expect(lista).toBeVisible()
    const caja = await lista.getByRole('option', { name: 'Parques' }).boundingBox()
    if (!caja) throw new Error('Sin opción Parques')
    const x = caja.x + caja.width / 2
    const y = caja.y + caja.height / 2
    const client = await page.context().newCDPSession(page)
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let paso = 1; paso <= 6; paso++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - paso * 20 }],
      })
      await page.waitForTimeout(16)
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    // Elegir al poner el dedo (pointerdown) cerraría la lista antes de poder desplazarla: es lo que se vio en un teléfono.
    await expect(lista).toBeVisible()
    await expect(boton).toHaveText(antes)
  })
})
