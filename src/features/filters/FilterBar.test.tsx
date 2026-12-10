// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { categoriesFixture, plazasFixture } from '../../test/fixtures.ts'
import { FilterBar } from './FilterBar.tsx'

function setup(overrides: Partial<ComponentProps<typeof FilterBar>> = {}) {
  const props: ComponentProps<typeof FilterBar> = {
    categories: categoriesFixture,
    categoryCounts: new Map([
      ['desayunos-y-cafe', 2],
      ['tacos-y-antojitos', 1],
      ['pizza', 1],
    ]),
    totalCount: 4,
    activeCategoryId: null,
    onCategoryChange: vi.fn(),
    categoryHref: (id) => (id ? `/categoria/${id}` : '/'),
    plazas: plazasFixture,
    puntos: [],
    selectedPlazaId: null,
    selectedPuntoId: null,
    activeClaseId: null,
    onElegir: vi.fn(),
    favoritesCount: 0,
    favoritesOnly: false,
    onToggleFavorites: vi.fn(),
    openNowCount: 0,
    openNowOnly: false,
    onToggleOpenNow: vi.fn(),
    filtersActive: false,
    onClear: vi.fn(),
    ...overrides,
  }
  render(<FilterBar {...props} />)
  return props
}

describe('FilterBar', () => {
  it('muestra categorías con su conteo y "Todo" activo por defecto', () => {
    setup()
    const chips = screen.getByRole('list', { name: 'Categorías' })
    expect(chips).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Todo/ })).toHaveAttribute('aria-current', 'true')
    /*
     * La cuenta va en el nombre del control, no dentro de él. En la pantalla se quitó por el mismo
     * motivo que en los interruptores: diecinueve cifras repetidas no dicen más que una, y el
     * número de lo que estás viendo ya lo dice la cabecera del panel, junto a la lista que cuenta.
     * Quien no ve la fila sí la necesita, porque no puede mirar cuál está llena.
     */
    const desayunos = screen.getByRole('link', { name: /Desayunos y café/ })
    expect(desayunos).toHaveAccessibleName('Desayunos y café 2')
    expect(desayunos).not.toHaveTextContent('2')
  })

  it('selecciona una categoría y al volver a pulsarla la quita', async () => {
    const props = setup()
    const enlace = screen.getByRole('link', { name: /Pizza/ })
    // Es un enlace de verdad: tiene su dirección, y un clic normal filtra sin recargar.
    expect(enlace).toHaveAttribute('href', '/categoria/pizza')
    await userEvent.click(enlace)
    expect(props.onCategoryChange).toHaveBeenCalledWith('pizza')

    const active = setup({ activeCategoryId: 'pizza' })
    const [, pizzaActive] = screen.getAllByRole('link', { name: /Pizza/ })
    expect(pizzaActive).toHaveAttribute('aria-current', 'true')
    // La elegida apunta a la vista sin categoría: pulsarla la quita.
    expect(pizzaActive).toHaveAttribute('href', '/')
    await userEvent.click(pizzaActive as HTMLElement)
    expect(active.onCategoryChange).toHaveBeenCalledWith(null)
  })

  it('la lista ofrece tipos de lugar y cada uno abre los suyos', async () => {
    const props = setup({
      puntos: [
        { id: 'punto-nandu', placeId: 'parque-nandu', name: 'Parque Nandú', clase: 'parque' },
        { id: 'punto-aguila', placeId: 'colegio-aguila', name: 'Colegio Águila', clase: 'escuela' },
        { id: 'punto-banco', placeId: 'banco-x', name: 'Banco X', clase: 'banco' },
      ],
    })
    const boton = screen.getByRole('button', { name: /^Filtrar por zona/ })
    const filas = () => screen.getAllByRole('option').map((o) => o.textContent)
    await userEvent.click(boton)
    expect(filas()).toEqual(['Toda Zibatá', 'Plazas', 'Parques', 'Escuelas', 'Bancos'])

    await userEvent.click(screen.getByRole('option', { name: 'Parques, Ver lista' }))
    expect(filas()).toEqual(['Parques', 'Todos los parques', 'Parque Nandú'])
    expect(props.onElegir).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('option', { name: 'Parque Nandú' }))
    expect(props.onElegir).toHaveBeenLastCalledWith({ tipo: 'punto', placeId: 'parque-nandu' })

    // Los tipos de negocio también abren su lista, con la fila que los elige a todos.
    await userEvent.click(boton)
    await userEvent.click(screen.getByRole('option', { name: 'Bancos, Ver lista' }))
    expect(filas()).toEqual(['Bancos', 'Todos los bancos', 'Banco X'])
    await userEvent.click(screen.getByRole('option', { name: 'Todos los bancos' }))
    expect(props.onElegir).toHaveBeenLastCalledWith({ tipo: 'clase', clase: 'banco' })
  })

  it('dentro de un tipo, la flecha izquierda regresa y no cierra la lista', async () => {
    setup()
    const boton = screen.getByRole('button', { name: /^Filtrar por zona/ })
    await userEvent.click(boton)
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    expect(screen.getByRole('listbox', { name: 'Plazas' })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('listbox', { name: 'Filtrar por zona' })).toBeInTheDocument()
    expect(boton).toHaveAttribute('aria-expanded', 'true')
  })

  it('la cápsula dice lo elegido: un tipo entero, una zona elegida en el mapa o todo Zibatá', () => {
    setup({
      activeClaseId: 'parque',
      puntos: [{ id: 'p', placeId: 'x', name: 'Parque X', clase: 'parque' }],
    })
    expect(screen.getByRole('button', { name: /^Filtrar por zona/ })).toHaveTextContent('Parques')
    setup({ selectedPlazaId: 'plaza-sur' })
    expect(screen.getAllByRole('button', { name: /^Filtrar por zona/ })[1]).toHaveTextContent(
      'Plaza Sur',
    )
  })

  it('la lista de zonas se recorre con el teclado', async () => {
    const props = setup({ selectedPlazaId: 'plaza-sur' })
    const boton = screen.getByRole('button', { name: /^Filtrar por zona/ })
    expect(boton).toHaveTextContent('Plaza Sur')
    await userEvent.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    // Con el ratón no se enciende el aro de foco.
    expect(boton).not.toHaveAttribute('data-teclado')
    await userEvent.keyboard('{Escape}')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    // Con el teclado sí: es la única señal de dónde está el foco.
    expect(boton).toHaveAttribute('data-teclado', 'si')
    expect(props.onElegir).not.toHaveBeenCalled()
  })

  it('con una plaza elegida ofrece la salida', async () => {
    // Elegir plaza acota la lista igual que un filtro, así que tiene que poder deshacerse.
    setup({ selectedPlazaId: 'plaza-sur' })
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument()
  })

  it('la barra no repite el conteo de resultados', () => {
    // La cifra vive en la cabecera del panel, al lado de la lista que cuenta. Aquí estaba lejos de
    // su contenido y era la tercera copia del mismo número.
    setup({ filtersActive: true, activeCategoryId: 'pizza' })
    expect(screen.queryByText(/resultados?$/)).not.toBeInTheDocument()
  })

  it('con filtros activos permite limpiarlos', async () => {
    const props = setup({ filtersActive: true, activeCategoryId: 'pizza' })
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(props.onClear).toHaveBeenCalled()
  })

  it('oculta "Limpiar filtros" y favoritos cuando no aplican', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /Favoritos/ })).not.toBeInTheDocument()
  })

  it('muestra el filtro de favoritos cuando hay alguno guardado', async () => {
    const props = setup({ favoritesCount: 2 })
    await userEvent.click(screen.getByRole('switch', { name: /Favoritos/ }))
    expect(props.onToggleFavorites).toHaveBeenCalled()
  })
})

describe('el filtro de abiertos', () => {
  it('no se dibuja cuando no hay nada abierto', () => {
    // Una pastilla que no puede dar resultados estorba más de lo que ayuda. A las cuatro de la
    // mañana desaparece sola.
    setup({ openNowCount: 0 })
    expect(screen.queryByRole('switch', { name: /Abierto ahora/ })).not.toBeInTheDocument()
  })

  it('anuncia cuántos hay abiertos y se puede pulsar', async () => {
    const onToggleOpenNow = vi.fn()
    setup({ openNowCount: 7, onToggleOpenNow })
    /*
     * `switch` y no `button`: los dos síes o noes de la fila son ajustes que quedan puestos, no
     * botones que se quedan hundidos, y el papel que se anuncia tiene que decir cuál de las dos
     * cosas es.
     */
    const interruptor = screen.getByRole('switch', { name: /Abierto ahora/ })
    /*
     * La cuenta va en el nombre del control, y en ningún sitio más. El interruptor se quedó desnudo
     * (sin caja, sin rótulo y sin cifra): de un filtro lo que importa es si está puesto, y el
     * número de resultados se ve en la fila de abajo. Quien no ve la pantalla sí la recibe.
     */
    expect(interruptor).toHaveAccessibleName('Abierto ahora, 7')
    expect(interruptor).not.toHaveTextContent('7')
    expect(screen.queryByText('7')).not.toBeInTheDocument()
    expect(interruptor).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(interruptor)
    expect(onToggleOpenNow).toHaveBeenCalled()
  })

  it('sigue a la vista cuando está puesto, aunque el conteo baje a cero', () => {
    // Si desapareciera al cerrar el último local, no habría forma de quitarlo y la lista se
    // quedaría vacía sin explicación.
    setup({ openNowCount: 0, openNowOnly: true })
    expect(screen.getByRole('switch', { name: /Abierto ahora/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })
})

describe('FilterBar: el carril baja de nivel con dos sectores', () => {
  const sectores = [
    {
      id: 'comida',
      slug: { es: 'comida', en: 'food' },
      label: { es: 'Comida y Bebida' },
      icon: 'utensils-crossed',
      order: 10,
    },
    {
      id: 'salud',
      slug: { es: 'salud', en: 'health' },
      label: { es: 'Salud' },
      icon: 'heart-pulse',
      order: 20,
    },
  ]
  const conSectores = (extra: Partial<ComponentProps<typeof FilterBar>> = {}) =>
    setup({
      sectors: sectores,
      sectorCounts: new Map([
        ['comida', 4],
        ['salud', 2],
      ]),
      activeSectorId: null,
      onSectorChange: vi.fn(),
      sectorHref: (id) => (id ? `/es/sector/${id}` : '/es'),
      ...extra,
    })

  it('sin sectores que elegir no dibuja nada nuevo: la guía queda como estaba', () => {
    setup()
    expect(screen.queryByRole('list', { name: 'Sectores' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Todo/ })).toBeInTheDocument()
  })

  it('arriba, el carril son los sectores: enlaces con su cuenta en el nombre, sin "Todo" ni ninguno elegido', () => {
    conSectores()
    expect(screen.queryByRole('list', { name: 'Categorías' })).not.toBeInTheDocument()
    const fila = within(screen.getByRole('list', { name: 'Sectores' }))
    expect(fila.queryByRole('link', { name: /Todo/ })).not.toBeInTheDocument()
    const salud = fila.getByRole('link', { name: 'Salud 2' })
    expect(salud).toHaveAttribute('href', '/es/sector/salud')
    expect(salud).not.toHaveAttribute('aria-current')
  })

  it('pulsar un sector lo elige', async () => {
    const { onSectorChange } = conSectores()
    await userEvent.click(screen.getByRole('link', { name: 'Salud 2' }))
    expect(onSectorChange).toHaveBeenCalledWith('salud')
  })

  it('dentro de un sector, el carril son sus categorías y el sector va primero, elegido: es su "Todo"', async () => {
    const { onSectorChange } = conSectores({ activeSectorId: 'salud' })
    const fila = within(screen.getByRole('list', { name: 'Categorías' }))
    expect(fila.queryByRole('link', { name: /^Todo/ })).not.toBeInTheDocument()
    // Fuera de la lista: es la cápsula fija, no se desplaza con las categorías.
    const salud = screen.getByRole('link', { name: /^Salud./ })
    expect(fila.queryByRole('link', { name: /^Salud./ })).not.toBeInTheDocument()
    expect(salud).toHaveAttribute('aria-current', 'true')
    expect(salud).toHaveAccessibleName('Salud. Ver todos los sectores')
    // Elegido, pulsarlo sube al nivel de los sectores.
    expect(salud).toHaveAttribute('href', '/es')
    await userEvent.click(salud)
    expect(onSectorChange).toHaveBeenCalledWith(null)
  })

  it('con una categoría puesta, el sector queda neutro y pulsarlo vuelve a todo el sector', async () => {
    const { onSectorChange, onCategoryChange } = conSectores({
      activeSectorId: 'salud',
      activeCategoryId: 'pizza',
    })
    const salud = screen.getByRole('link', { name: /^Salud./ })
    expect(salud).not.toHaveAttribute('aria-current')
    expect(salud).toHaveAccessibleName('Salud. Todas las categorías del sector')
    expect(salud).toHaveAttribute('href', '/es/sector/salud')
    await userEvent.click(salud)
    expect(onSectorChange).toHaveBeenCalledWith('salud')

    // La categoría elegida lleva una ✕, y quitarla deja el sector (no la portada).
    const pizza = screen.getByRole('link', { name: /Pizza/ })
    expect(pizza).toHaveAttribute('aria-current', 'true')
    expect(pizza).toHaveAttribute('href', '/es/sector/salud')
    expect(pizza.querySelector('svg.lucide-x')).not.toBeNull()
    await userEvent.click(pizza)
    expect(onSectorChange).toHaveBeenLastCalledWith('salud')
    expect(onCategoryChange).not.toHaveBeenCalled()
  })

  it('las categorías que no están elegidas no llevan ✕', () => {
    conSectores({ activeSectorId: 'salud' })
    expect(
      screen.getByRole('list', { name: 'Categorías' }).querySelector('svg.lucide-x'),
    ).toBeNull()
  })
})
