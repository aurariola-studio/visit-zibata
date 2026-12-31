// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { catalogFixture, makePlace, plazasFixture } from '../../test/fixtures.ts'
import { renderWithCatalog } from '../../test/render.tsx'
import { countByCategory } from '../filters/filters.ts'
import { PlazaPanel } from '../plazas/PlazaPanel.tsx'
import { PlaceList } from './PlaceList.tsx'

// Lo que la lista deja para después del pintado se guarda aquí, y la prueba decide cuándo corre.
const pendientes: Array<() => void> = []
vi.mock('../../lib/despuesDePintar.ts', () => ({
  despuesDePintar: (fn: () => void) => {
    pendientes.push(fn)
    return () => {}
  },
}))

const [zonaA, zonaB] = plazasFixture as unknown as [
  (typeof plazasFixture)[number],
  (typeof plazasFixture)[number],
]
const veinte = (plazaId: string) =>
  Array.from({ length: 20 }, (_, i) =>
    makePlace({ id: `${plazaId}-${i}`, plazaId, name: `Local ${i}`, giros: ['cafeteria'] }),
  )
const filas = () => within(screen.getByRole('list', { name: 'Lugares' })).getAllByRole('listitem')
const seguir = async () => {
  // Recién montada, el efecto que aparta el trabajo puede no haber corrido todavía.
  await act(async () => {})
  await act(async () => {
    for (const fn of pendientes.splice(0)) fn()
  })
}

describe('PlaceList', () => {
  beforeEach(() => {
    pendientes.length = 0
  })

  it('pinta primero las filas de arriba y el resto justo después', async () => {
    await renderWithCatalog(
      <PlaceList places={veinte(zonaA.id)} onOpen={vi.fn()} label="Lugares" />,
    )
    expect(filas()).toHaveLength(12)
    await seguir()
    expect(filas()).toHaveLength(20)
  })

  // Las pruebas corren como en teléfono (`matchMedia` no coincide) y con 768 px de alto.
  it('bajo la cabecera de una zona construye solo las filas que caben en el teléfono', async () => {
    await renderWithCatalog(
      <PlaceList places={veinte(zonaA.id)} onOpen={vi.fn()} label="Lugares" bajoCabecera />,
    )
    expect(filas()).toHaveLength(3)
    await seguir()
    expect(filas()).toHaveLength(20)
  })

  it('las pinta todas de una vez si se le pide', async () => {
    await renderWithCatalog(
      <PlaceList places={veinte(zonaA.id)} onOpen={vi.fn()} label="Lugares" deUnaVez />,
    )
    expect(filas()).toHaveLength(20)
  })

  it('al cambiar de zona vuelve a empezar por las filas de arriba', async () => {
    const catalogo = catalogFixture()
    function Cambiante() {
      const [zona, setZona] = useState(zonaA)
      const locales = veinte(zona.id)
      return (
        <>
          <button type="button" onClick={() => setZona(zonaB)}>
            otra zona
          </button>
          <PlazaPanel
            plaza={zona}
            places={locales}
            categoryCounts={countByCategory(locales, catalogo)}
            filtersActive={false}
            activeCategoryId={null}
            onCategoryChange={vi.fn()}
            categoryHref={() => '/'}
            onClearFilters={vi.fn()}
            onOpenPlace={vi.fn()}
            onClose={vi.fn()}
          />
        </>
      )
    }
    await renderWithCatalog(<Cambiante />)
    await seguir()
    const lugares = () => screen.getAllByRole('link', { name: /^Ver detalles de/ })
    expect(lugares()).toHaveLength(20)
    await userEvent.click(screen.getByRole('button', { name: 'otra zona' }))
    expect(lugares()).toHaveLength(3)
    await seguir()
    expect(lugares()).toHaveLength(20)
  })
})
