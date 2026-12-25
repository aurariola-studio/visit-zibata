import { expect, test } from './base.ts'
import { LOCAL, openApp, panel, waitForMap, waitForSheet } from './helpers.ts'

const guardado = (page: import('./base.ts').Page, clave: string) =>
  page.evaluate((k) => JSON.parse(window.localStorage.getItem(k) ?? 'null'), clave)

test.describe('Las cuatro marcas de un lugar', () => {
  test('Visitado abre el favorito y las estrellas, quitarlo las borra y Deshacer las devuelve', async ({
    page,
  }) => {
    await openApp(page, { path: `lugar/${LOCAL.slug}` })
    await waitForSheet(page)
    const ficha = panel(page)
    const corazon = ficha.getByRole('button', { name: `Guardar en favoritos: ${LOCAL.name}` })
    const rating = ficha.locator('[class*="_rating_"]')

    // Sin Visitado no hay corazón ni estrellas.
    await expect(corazon).toHaveAttribute('aria-disabled', 'true')
    await expect(rating).toHaveCount(0)

    await ficha.getByRole('button', { name: `Ya lo visité, ${LOCAL.name}` }).click()
    const visitado = ficha.getByRole('button', { name: `Visitado, ${LOCAL.name}` })
    await expect(visitado).toHaveAttribute('aria-pressed', 'true')
    await corazon.click()
    await rating.locator('[data-value="4"]').click()
    await page.mouse.move(0, 0)
    await expect(rating.locator('p')).toHaveText('Calificado con 4 estrellas')
    await expect(
      ficha.getByRole('button', { name: `Quitar de favoritos: ${LOCAL.name}` }),
    ).toBeVisible()

    // Sobrevive a una recarga: todo vive en este dispositivo.
    await page.reload()
    await waitForSheet(page)
    expect(await guardado(page, 'zibata:calificaciones')).toMatchObject({ [LOCAL.id]: 4 })
    expect(await guardado(page, 'zibata:favoritos')).toContain(LOCAL.id)
    expect(Object.keys((await guardado(page, 'zibata:visitas')) ?? {})).toContain(LOCAL.id)

    // Quitar Visitado se lleva el corazón y las estrellas, y el aviso permite deshacerlo.
    await visitado.click()
    await expect(page.getByText('Visitado quitado, con tu corazón y tus estrellas.')).toBeVisible()
    await expect(ficha.getByRole('button', { name: `Ya lo visité, ${LOCAL.name}` })).toBeVisible()
    await expect(rating).toHaveCount(0)
    expect(await guardado(page, 'zibata:favoritos')).not.toContain(LOCAL.id)
    expect(await guardado(page, 'zibata:calificaciones')).not.toHaveProperty(LOCAL.id)

    await page.getByRole('button', { name: 'Deshacer' }).click()
    await expect(ficha.getByRole('button', { name: `Visitado, ${LOCAL.name}` })).toBeVisible()
    await expect(
      ficha.getByRole('button', { name: `Quitar de favoritos: ${LOCAL.name}` }),
    ).toBeVisible()
    await expect(ficha.locator('[class*="_rating_"] p')).toHaveText('Calificado con 4 estrellas')
    expect(await guardado(page, 'zibata:calificaciones')).toMatchObject({ [LOCAL.id]: 4 })
  })

  test('quien ya tenía corazón y nota sin visita, queda Visitado al abrir la guía', async ({
    page,
  }) => {
    await page.addInitScript((id) => {
      window.localStorage.setItem('zibata:favoritos', JSON.stringify([id]))
      window.localStorage.setItem('zibata:calificaciones', JSON.stringify({ [id]: 3 }))
    }, LOCAL.id)
    await openApp(page)
    await waitForMap(page)
    await expect
      .poll(async () => Object.keys((await guardado(page, 'zibata:visitas')) ?? {}))
      .toContain(LOCAL.id)
    // Y lo suyo sigue donde estaba.
    expect(await guardado(page, 'zibata:favoritos')).toContain(LOCAL.id)
    expect(await guardado(page, 'zibata:calificaciones')).toMatchObject({ [LOCAL.id]: 3 })
  })
})
