// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { localProfileSnapshot } from '../favorites/socialStats.ts'
import { visitsStore } from '../visits/useVisits.ts'
import { notaEn, RatingStars } from './RatingStars.tsx'
import { ratingsStore } from './useRatings.ts'

const stored = () => JSON.parse(window.localStorage.getItem('zibata:calificaciones') ?? '{}')

describe('RatingStars', () => {
  beforeEach(() => {
    // El almacén solo atiende el evento `storage` si alguien está suscrito.
    for (const almacen of [ratingsStore, visitsStore]) almacen.subscribe(() => {})
    window.localStorage.clear()
    // El almacén cachea en memoria: se fuerza una relectura entre pruebas.
    for (const key of ['zibata:calificaciones', 'zibata:visitas']) {
      window.dispatchEvent(new StorageEvent('storage', { key }))
    }
    // Las estrellas solo existen en un local ya visitado: aquí lo está desde antes.
    visitsStore.write(new Map([['cafe-aurora', ['2026-12-01']]]))
  })

  it('sin Visitado no se puede calificar, ni por un gesto que se cuele', async () => {
    visitsStore.write(new Map())
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    await userEvent.click(
      screen.getByRole('radio', { name: 'Calificar Café Aurora con 4 estrellas' }),
    )
    expect(stored()).toEqual({})
  })

  it('guarda la calificación en este dispositivo', async () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    expect(screen.getByText('Califica este lugar')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('radio', { name: 'Calificar Café Aurora con 4 estrellas' }),
    )
    expect(stored()).toEqual({ 'cafe-aurora': 4 })
    expect(screen.getByText('Calificado con 4 estrellas')).toBeInTheDocument()
  })

  it('la mitad izquierda de una estrella pone el medio punto', async () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    await userEvent.click(
      screen.getByRole('radio', { name: 'Calificar Café Aurora con 3,5 estrellas' }),
    )
    expect(stored()).toEqual({ 'cafe-aurora': 3.5 })
  })

  it('al enfocar un valor se ve qué nota caería, sin guardarla', async () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    act(() => {
      screen.getByRole('radio', { name: 'Calificar Café Aurora con 2,5 estrellas' }).focus()
    })
    expect(screen.getByText('Calificar con 2,5 estrellas')).toBeInTheDocument()
    expect(stored()).toEqual({})
  })

  it('volver a pulsar la misma nota la quita', async () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    const half = screen.getByRole('radio', { name: 'Calificar Café Aurora con 0,5 estrellas' })
    await userEvent.click(half)
    expect(stored()).toEqual({ 'cafe-aurora': 0.5 })
    await userEvent.click(half)
    expect(stored()).toEqual({})
  })

  it('bajo el puntero da la mitad que toca, la de la punta en su orilla y 0 más allá', () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    const escala = screen.getByRole('group')
    // jsdom no mide: cinco estrellas de 48 desde x = 10, en una fila de y = 100 a 144.
    const caja = (left: number, right: number) =>
      ({ left, right, top: 100, bottom: 144 }) as DOMRect
    vi.spyOn(escala, 'getBoundingClientRect').mockReturnValue(caja(10, 250))
    escala.querySelectorAll<HTMLElement>('[data-value]').forEach((mitad, i) => {
      vi.spyOn(mitad, 'getBoundingClientRect').mockReturnValue(caja(10 + i * 24, 34 + i * 24))
    })
    expect(notaEn(escala, 10, 120)).toBe(0.5)
    expect(notaEn(escala, 83, 120)).toBe(2)
    expect(notaEn(escala, 250, 120)).toBe(5)
    // La orilla, 24 px por cada lado: pasarse un poco no la quita.
    expect(notaEn(escala, -14, 120)).toBe(0.5)
    expect(notaEn(escala, 274, 120)).toBe(5)
    expect(notaEn(escala, 83, 76)).toBe(2)
    expect(notaEn(escala, 83, 168)).toBe(2)
    for (const [x, y] of [
      [-15, 120],
      [275, 120],
      [83, 75],
      [83, 169],
    ] as const) {
      expect(notaEn(escala, x, y), `${x}, ${y}`).toBe(0)
    }
  })

  it('la foto local incluye favoritos, calificaciones y visitas para una futura cuenta', async () => {
    render(<RatingStars placeId="cafe-aurora" placeName="Café Aurora" />)
    await userEvent.click(
      screen.getByRole('radio', { name: 'Calificar Café Aurora con 5 estrellas' }),
    )
    expect(localProfileSnapshot()).toEqual({
      favorites: [],
      ratings: { 'cafe-aurora': 5 },
      interactions: {},
      visits: { 'cafe-aurora': ['2026-12-01'] },
      porVisitar: [],
    })
  })
})
