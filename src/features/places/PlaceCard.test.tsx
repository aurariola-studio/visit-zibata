// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { colorDeSector } from '../../config/sectorColors.ts'
import { categoriesFixture, makePlace, makePlaza, plazasFixture } from '../../test/fixtures.ts'
import { InMemoryPlacesRepository, renderWithCatalog } from '../../test/render.tsx'
import { PlaceCard } from './PlaceCard.tsx'

const allDay = {
  mon: ['00:00-24:00'],
  tue: ['00:00-24:00'],
  wed: ['00:00-24:00'],
  thu: ['00:00-24:00'],
  fri: ['00:00-24:00'],
  sat: ['00:00-24:00'],
  sun: ['00:00-24:00'],
}

describe('PlaceCard', () => {
  beforeEach(() => window.localStorage.clear())

  it('muestra nombre y categoría, y deja el número de local para la ficha', async () => {
    const place = makePlace({
      id: 'trigo',
      plazaId: 'plaza-sur',
      name: 'Trigo',
      giros: ['cafeteria'],
    })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Trigo')).toBeInTheDocument()
    expect(screen.getByText('Cafetería')).toBeInTheDocument()
    // Solo una minoría de locales publica su número: en la lista dejaría filas desiguales.
    expect(screen.queryByText(/Local 12/)).not.toBeInTheDocument()
  })

  it('nombra todos sus giros, en orden, y la plaza cuando corresponde', async () => {
    const place = makePlace({
      id: 'trigo',
      plazaId: 'plaza-sur',
      name: 'Trigo',
      giros: ['panaderia', 'cafeteria'],
    })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} showPlaza />)
    expect(screen.getByText('Panadería y Cafetería')).toBeInTheDocument()
    expect(screen.getByText(/Plaza Sur/)).toBeInTheDocument()
  })

  it('cada giro lleva su icono junto al texto', async () => {
    const place = makePlace({
      id: 'trigo',
      plazaId: 'plaza-sur',
      name: 'Trigo',
      giros: ['panaderia', 'cafeteria'],
    })
    const { container } = await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Panadería y Cafetería')).toBeInTheDocument()
    expect(container.querySelectorAll('[class*="category"] svg')).toHaveLength(2)
  })

  it('los iconos llevan la tinta de su sector, la misma para todas sus categorías', async () => {
    // Pizza y taquería son categorías distintas del mismo sector: si algún día vuelve a pintarse
    // por categoría, saldrían dos colores.
    const categorias = categoriesFixture.map((c) => ({
      ...c,
      sectorId: c.id === 'desayunos-y-cafe' ? 'servicios' : 'comida-y-bebida',
    }))
    const sector = (id: string, order: number) => ({
      id,
      slug: { es: id, en: id },
      label: { es: id },
      icon: 'x',
      order,
    })
    class ConSectores extends InMemoryPlacesRepository {
      async getSectors() {
        return [sector('comida-y-bebida', 1), sector('servicios', 2)]
      }
    }
    const place = makePlace({
      id: 'mixto',
      plazaId: 'plaza-sur',
      name: 'Mixto',
      giros: ['pizza', 'taqueria', 'cafeteria'],
    })
    const { container } = await renderWithCatalog(
      <PlaceCard place={place} onOpen={vi.fn()} />,
      new ConSectores({ categories: categorias, plazas: plazasFixture, places: [place] }),
    )
    const iconos = [...container.querySelectorAll<SVGElement>('[class*="category"] svg')]
    expect(iconos.length).toBeGreaterThanOrEqual(2)
    // El color esperado se escribe con el mismo mecanismo, para comparar lo que el navegador entiende.
    const comoLoLee = (color: string) => {
      const el = document.createElement('span')
      el.style.color = color
      return el.style.color
    }
    expect(iconos[0]?.style.color).toBe(comoLoLee(colorDeSector('comida-y-bebida').tinta))
    expect(iconos[1]?.style.color).toBe(iconos[0]?.style.color)
    // Un giro de otro sector lleva el de ese sector, si cabe en la línea.
    if (iconos[2]) {
      expect(iconos[2].style.color).toBe(comoLoLee(colorDeSector('servicios').tinta))
    }
  })
  it('nombra los giros que caben en la línea y cuenta el resto', async () => {
    // "Panadería, Cafetería y Taquería" son treinta y seis letras y no entran en una línea de
    // teléfono: se nombran las dos que caben y la tercera se cuenta. El title las lleva todas.
    const place = makePlace({
      id: 'trigo',
      plazaId: 'plaza-sur',
      name: 'Trigo',
      giros: ['panaderia', 'cafeteria', 'taqueria'],
    })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Panadería y Cafetería')).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(screen.getByTitle('Panadería, Cafetería y Taquería')).toBeInTheDocument()
  })

  it('abre el detalle al pulsar la tarjeta', async () => {
    const onOpen = vi.fn()
    const place = makePlace({ id: 'x', plazaId: 'plaza-norte', name: 'Pizzería Norte' })
    await renderWithCatalog(<PlaceCard place={place} onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('link', { name: 'Ver detalles de Pizzería Norte' }))
    expect(onOpen).toHaveBeenCalledWith(place)
  })

  it('la tarjeta no lleva ninguna marca: todo se marca en la ficha, donde Visitado abre el corazón', async () => {
    const place = makePlace({ id: 'x', plazaId: 'plaza-norte', name: 'Pizzería Norte' })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('la fila de estado', () => {
  const nunca = {
    mon: [],
    tue: [],
    wed: [],
    thu: [],
    fri: [],
    sat: [],
    sun: [],
  }

  it('un local abierto dice hasta qué hora, con palabras', async () => {
    const place = makePlace({ id: 'abre', plazaId: 'plaza-sur', name: 'Abre', hours: allDay })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    // De 00:00 a 24:00 todos los días no cierra nunca: se dice 24 horas, no "hasta 00:00".
    expect(screen.getByText('Abierto 24 horas')).toBeInTheDocument()
  })

  it('un local cerrado todos los días solo dice "Cerrado", sin inventar una hora', async () => {
    const place = makePlace({ id: 'cierra', plazaId: 'plaza-sur', name: 'Cierra', hours: nunca })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Cerrado')).toBeInTheDocument()
    expect(screen.queryByText(/Abierto/)).not.toBeInTheDocument()
  })

  it('un local en obra lo dice, aunque su horario diga que a esta hora abre', async () => {
    const place = makePlace({
      id: 'obra',
      plazaId: 'plaza-sur',
      name: 'En obra',
      hours: allDay,
      cierre: { motivo: 'remodelacion', desde: '2026-10-09' },
    })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Cerrado temporalmente')).toBeInTheDocument()
    expect(screen.queryByText(/Abierto/)).not.toBeInTheDocument()
  })

  it('un local sin horario no se da por cerrado: dice que no se sabe', async () => {
    // Es la distinción que justifica el tercer estado. Decir "Cerrado" de los que no tienen horario
    // sería afirmar lo que la guía no sabe.
    const place = makePlace({ id: 'sin', plazaId: 'plaza-sur', name: 'Sin' })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Sin horario')).toBeInTheDocument()
    expect(screen.queryByText(/Abierto/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Cerrado/)).not.toBeInTheDocument()
  })

  it('un local con cita y sin días no dice "Sin horario": dice cómo se entra', async () => {
    // La ficha ya dice que se recomienda reservar. "Sin horario" la contradiría.
    const place = makePlace({
      id: 'cita',
      plazaId: 'plaza-sur',
      name: 'Con cita',
      hours: { byAppointment: true },
    })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Con cita', { selector: '[data-estado]' })).toBeInTheDocument()
    expect(screen.queryByText('Sin horario')).not.toBeInTheDocument()
  })

  it('el estado es la descripción del enlace, para quien no lo ve', async () => {
    // El nombre accesible lo fija el aria-label y tapa el texto de dentro: sin la descripción, un
    // lector nunca diría si el local está abierto.
    const place = makePlace({ id: 'abre', plazaId: 'plaza-sur', name: 'Abre', hours: allDay })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByRole('link', { name: 'Ver detalles de Abre' })).toHaveAccessibleDescription(
      'Abierto 24 horas',
    )
  })

  it('la fila no se copia como fragmento en los buscadores', async () => {
    const place = makePlace({ id: 'abre', plazaId: 'plaza-sur', name: 'Abre', hours: allDay })
    await renderWithCatalog(<PlaceCard place={place} onOpen={vi.fn()} />)
    expect(screen.getByText('Abierto 24 horas')).toHaveAttribute('data-nosnippet')
  })
})
describe('la tarjeta de un punto de interés', () => {
  it('en lugar de una zona dice su calle', async () => {
    const punto = {
      ...makePlaza({ id: 'punto-prueba', placeIds: ['suelto'], address: 'Calle Inventada 12' }),
      tipo: 'punto' as const,
      geometry: undefined,
      cerca: { plazaId: 'plaza-sur', metros: 250 },
    }
    const place = makePlace({ id: 'suelto', plazaId: 'punto-prueba', name: 'Suelto' })
    const datos = {
      categories: categoriesFixture,
      plazas: [...plazasFixture, punto],
      places: [place],
    }
    await renderWithCatalog(
      <PlaceCard place={place} onOpen={vi.fn()} showPlaza />,
      new InMemoryPlacesRepository(datos),
    )
    expect(screen.getByText('Calle Inventada 12')).toBeInTheDocument()
    expect(screen.queryByText(/A 250 m de/)).not.toBeInTheDocument()
  })

  it('sin calle en Maps dice a cuánto queda de la zona más cercana', async () => {
    const punto = {
      ...makePlaza({ id: 'punto-prueba', placeIds: ['suelto'], address: null }),
      tipo: 'punto' as const,
      geometry: undefined,
      cerca: { plazaId: 'plaza-sur', metros: 250 },
    }
    const place = makePlace({ id: 'suelto', plazaId: 'punto-prueba', name: 'Suelto' })
    const datos = {
      categories: categoriesFixture,
      plazas: [...plazasFixture, punto],
      places: [place],
    }
    await renderWithCatalog(
      <PlaceCard place={place} onOpen={vi.fn()} showPlaza />,
      new InMemoryPlacesRepository(datos),
    )
    expect(screen.getByText('A 250 m de Plaza Sur')).toBeInTheDocument()
    expect(screen.queryByText('Plaza punto-prueba')).not.toBeInTheDocument()
  })
})
