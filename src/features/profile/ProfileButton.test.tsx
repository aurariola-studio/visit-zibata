// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InMemoryPlacesRepository, renderWithCatalog } from '../../test/render.tsx'
import { favoritesStore } from '../favorites/useFavorites.ts'
import { porVisitarStore } from '../marcas/porVisitarStore.ts'
import { interactionsStore } from '../ranking/preferences.ts'
import { ratingsStore } from '../ratings/useRatings.ts'
import { today, visitsStore } from '../visits/useVisits.ts'
import { ProfileButton } from './ProfileButton.tsx'

afterEach(() => {
  favoritesStore.write(new Set())
  ratingsStore.write(new Map())
  interactionsStore.write(new Map())
  visitsStore.write(new Map())
  porVisitarStore.write(new Set())
})

/** La hoja viaja en su propio trozo de JS: se espera a que cargue, como en el navegador. */
const openSheet = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Tu Zibatá' }))
  return screen.findByRole('dialog', { name: 'Tu Zibatá' })
}

describe('ProfileButton', () => {
  it('sin nada hecho invita a empezar en cada hoja, sin inventar cifras', async () => {
    // Abrir fichas no es haber ido: con solo eso, las cuatro hojas siguen vacías.
    interactionsStore.write(new Map([['cafe-aurora', { opens: 4, lastOpenedAt: Date.now() }]]))
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={vi.fn()} />)
    const sheet = await openSheet()

    expect(within(sheet).getByRole('tab', { name: 'Sellos' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(within(sheet).getByText(/Todo Zibatá por estrenar/)).toBeInTheDocument()
    expect(within(sheet).getAllByText('0 de 2')[0]).toBeInTheDocument()

    await userEvent.click(within(sheet).getByRole('tab', { name: 'Podio' }))
    // Los tres puestos se enseñan apagados, para que la hoja no quede en blanco.
    expect(sheet.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(3)

    await userEvent.click(within(sheet).getByRole('tab', { name: 'Gustos' }))
    // Gustos explica qué marcar para llenarse, sin inventar ninguno.
    expect(within(sheet).getByText(/qué tipo de lugar te gusta/)).toBeInTheDocument()
    expect(within(sheet).queryAllByRole('listitem')).toHaveLength(0)

    await userEvent.click(within(sheet).getByRole('tab', { name: 'Lugares' }))
    expect(within(sheet).getByText(/se agrupan aquí por sector/)).toBeInTheDocument()
    // Tu Zibatá es para ver: la pestaña vacía no ofrece ninguna acción.
    expect(within(sheet).queryByRole('button', { name: 'Explorar lugares' })).toBeNull()
  })

  it('marca las zonas visitadas, sin convertirlas en botones', async () => {
    visitsStore.write(
      new Map([
        ['cafe-aurora', ['2026-09-20', today()]],
        ['tacos-el-farol', [today()]],
      ]),
    )
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Tu Zibatá' })).toHaveAttribute('data-active', 'true')
    const sheet = await openSheet()
    // Las dos visitas son de Plaza Norte: Plaza Sur sigue en la hoja, sin visitar (en blanco y gris).
    expect(within(sheet).getAllByText('1 de 2')[0]).toBeInTheDocument()
    const zonas = within(sheet).getByRole('list', { name: 'Plazas' })
    expect(
      within(zonas)
        .getAllByRole('listitem')
        .map((item) => item.dataset.visited)
        .sort(),
    ).toEqual(['false', 'true'])
    expect(within(zonas).queryAllByRole('button')).toHaveLength(0)
  })

  it('elige tus tres y enseña lo que has hecho con ellos', async () => {
    ratingsStore.write(
      new Map([
        ['panaderia-trigo', 5],
        ['cafe-aurora', 3],
      ]),
    )
    visitsStore.write(new Map([['tacos-el-farol', ['2026-09-01', '2026-09-02']]]))
    favoritesStore.write(new Set(['pizza-norte', 'tacos-el-farol']))
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={vi.fn()} />)
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('tab', { name: 'Podio' }))

    // `link` y no `button`: cada fila del podio lleva a la ficha de ese lugar, que tiene dirección
    // propia, así que es un enlace de verdad y se anuncia como tal.
    const filas = within(sheet).getAllByRole('link', { name: /^Puesto \d[,.]/ })
    // Primero las estrellas (5 y 3), luego el corazón; entre dos con corazón gana el visitado más
    // reciente y el otro se queda fuera.
    expect(filas.map((fila) => fila.getAttribute('aria-label'))).toEqual([
      'Puesto 1. Ver detalles de Trigo',
      'Puesto 2. Ver detalles de Café Aurora',
      'Puesto 3, favorito. Ver detalles de Tacos El Farol',
    ])
    // El detalle es lo que has hecho con el lugar, nunca el criterio que lo ordena.
    expect(filas[0]).toHaveTextContent('Plaza Sur')
    expect(filas[0]).toHaveTextContent('5 ★')
    expect(filas[2]).toHaveTextContent('Favorito')
  })

  it('Gustos cuenta un voto por local, solo de favoritos y de 4 o 5 estrellas, y deja el resto apagado', async () => {
    // Un favorito y un 5 suman; un 2, o haber ido sin más, no.
    favoritesStore.write(new Set(['cafe-aurora']))
    ratingsStore.write(
      new Map([
        ['panaderia-trigo', 5],
        ['tacos-el-farol', 2],
      ]),
    )
    visitsStore.write(new Map([['pizza-norte', [today()]]]))
    const sector = (id: string, es: string, order: number) => ({
      id,
      slug: { es: id, en: id },
      label: { es, en: es },
      icon: 'utensils-crossed',
      order,
    })
    const base = new InMemoryPlacesRepository()
    const repo = Object.assign(base, {
      getCategories: async () =>
        (await new InMemoryPlacesRepository().getCategories()).map((c) => ({
          ...c,
          sectorId: 'comer',
        })),
      getSectors: async () => [sector('comer', 'Comer', 1), sector('otro', 'Otro', 2)],
    })
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={vi.fn()} />, repo)
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('tab', { name: 'Gustos' }))

    const comer = within(sheet).getByText('Comer').closest('li')
    expect(comer).toHaveTextContent(/^2\s*Comer/)
    // El sector sin gustos es solo la casilla: no se anuncia.
    expect(sheet.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(1)
    expect(within(sheet).queryByText(/qué tipo de lugar te gusta/)).not.toBeInTheDocument()
  })

  it('Lugares junta lo visitado y lo guardado, y cada uno abre su ficha', async () => {
    visitsStore.write(new Map([['cafe-aurora', [today()]]]))
    favoritesStore.write(new Set(['cafe-aurora']))
    porVisitarStore.write(new Set(['tacos-el-farol', 'cafe-aurora']))
    const onOpenPlace = vi.fn()
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={onOpenPlace} />)
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('tab', { name: 'Lugares' }))

    const aurora = within(sheet).getByRole('link', { name: /Café Aurora/ })
    const farol = within(sheet).getByRole('link', { name: /Tacos El Farol/ })
    expect(aurora).toHaveTextContent('Visitado')
    expect(aurora).toHaveTextContent('favorito')
    // Un lugar visitado puede estar también guardado, y dice las dos cosas.
    expect(aurora).toHaveTextContent('Guardado')
    expect(farol).toHaveTextContent('Guardado')
    expect(farol).not.toHaveTextContent('Visitado')
    expect(farol).not.toHaveTextContent('favorito')
    await userEvent.click(farol)
    expect(onOpenPlace).toHaveBeenCalledWith(expect.objectContaining({ id: 'tacos-el-farol' }))
  })

  it('se pasa de hoja con las flechas, Inicio y Fin', async () => {
    await renderWithCatalog(<ProfileButton onOpenInfo={vi.fn()} onOpenPlace={vi.fn()} />)
    const sheet = await openSheet()
    const sellos = within(sheet).getByRole('tab', { name: 'Sellos' })
    // Al abrir, el foco entra en la pestaña activa: se sigue con el teclado sin buscar dónde está.
    expect(sellos).toHaveFocus()

    await userEvent.keyboard('{ArrowRight}')
    expect(within(sheet).getByRole('tab', { name: 'Podio' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(within(sheet).getByRole('tab', { name: 'Podio' })).toHaveFocus()

    await userEvent.keyboard('{End}')
    expect(within(sheet).getByRole('tab', { name: 'Lugares' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    // Desde la primera, la flecha izquierda da la vuelta a la última.
    await userEvent.keyboard('{Home}{ArrowLeft}')
    expect(within(sheet).getByRole('tab', { name: 'Lugares' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('un lugar de la hoja abre su ficha, y el pie lleva a las páginas de la guía', async () => {
    favoritesStore.write(new Set(['cafe-aurora']))
    const onOpenPlace = vi.fn()
    const onOpenInfo = vi.fn()
    await renderWithCatalog(<ProfileButton onOpenInfo={onOpenInfo} onOpenPlace={onOpenPlace} />)
    let sheet = await openSheet()

    await userEvent.click(within(sheet).getByRole('tab', { name: 'Podio' }))
    await userEvent.click(
      within(sheet).getByRole('link', {
        name: /^Puesto 1(, favorito)?\. Ver detalles de Café Aurora$/,
      }),
    )
    expect(onOpenPlace).toHaveBeenCalledWith(expect.objectContaining({ id: 'cafe-aurora' }))

    sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('link', { name: 'Contacto' }))
    expect(onOpenInfo).toHaveBeenCalledWith('sugerir')
  })
})
