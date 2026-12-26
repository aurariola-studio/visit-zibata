// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  categoriesFixture,
  makePlace,
  makePlaza,
  placesFixture,
  plazasFixture,
} from '../../test/fixtures.ts'
import { InMemoryPlacesRepository, renderWithCatalog } from '../../test/render.tsx'
import { favoritesStore } from '../favorites/useFavorites.ts'
import { ExplorePanel } from './ExplorePanel.tsx'

const punto = {
  ...makePlaza({ id: 'punto-suelto', name: 'Punto Suelto', placeIds: ['suelto'] }),
  tipo: 'punto' as const,
  geometry: undefined,
}
const suelto = makePlace({ id: 'suelto', slug: 'suelto', plazaId: 'punto-suelto', name: 'Suelto' })

describe('Explora Zibatá', () => {
  it('lista los puntos de interés junto a las zonas, y cada uno abre la ficha de su local', async () => {
    const onOpenPlace = vi.fn()
    await renderWithCatalog(
      <ExplorePanel onSelectPlaza={vi.fn()} onOpenPlace={onOpenPlace} />,
      new InMemoryPlacesRepository({
        categories: categoriesFixture,
        plazas: [...plazasFixture, punto],
        places: [suelto],
      }),
    )
    // Las zonas de la prueba siguen ahí.
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(plazasFixture.length - 1)
    const enlace = screen.getByRole('link', { name: /Punto Suelto/ })
    expect(enlace).toHaveAttribute('href', expect.stringContaining('suelto'))
    await userEvent.click(enlace)
    expect(onOpenPlace).toHaveBeenCalledWith(expect.objectContaining({ id: 'suelto' }))
  })

  describe('orden', () => {
    const pintar = () =>
      renderWithCatalog(
        <ExplorePanel onSelectPlaza={vi.fn()} onOpenPlace={vi.fn()} />,
        new InMemoryPlacesRepository({
          categories: categoriesFixture,
          plazas: [...plazasFixture, punto],
          places: [...placesFixture, suelto],
        }),
      )
    const nombres = () =>
      screen.getAllByRole('link').map((enlace) => enlace.getAttribute('aria-label')?.split(',')[0])

    afterEach(() => favoritesStore.write(new Set()))

    it('sin nada marcado va por más lugares primero', async () => {
      await pintar()
      expect(nombres()).toEqual(['Plaza Norte', 'Plaza Sur', 'Punto Suelto'])
    })

    it('un favorito sube su zona, aunque sea un punto con un solo local', async () => {
      favoritesStore.write(new Set(['suelto']))
      await pintar()
      expect(nombres()[0]).toBe('Punto Suelto')
    })
  })

  it('cada fila lleva el ícono de su clase y no una cifra', async () => {
    const { container } = await renderWithCatalog(
      <ExplorePanel onSelectPlaza={vi.fn()} onOpenPlace={vi.fn()} />,
      new InMemoryPlacesRepository({
        categories: categoriesFixture,
        plazas: [...plazasFixture, punto],
        places: [...placesFixture, suelto],
      }),
    )
    for (const gota of container.querySelectorAll('[class*="plazaGota"]')) {
      expect(gota.textContent).toBe('')
    }
  })
})
