// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { localProfileSnapshot } from '../favorites/socialStats.ts'
import { notaEn, RatingStars } from './RatingStars.tsx'

const stored = () => JSON.parse(window.localStorage.getItem('zibata:calificaciones') ?? '{}')

describe('RatingStars', () => {
  beforeEach(() => {
    window.localStorage.clear()
    // El almacén cachea en memoria: se fuerza una relectura entre pruebas.
    window.dispatchEvent(new StorageEvent('storage', { key: 'zibata:calificaciones' }))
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

  it('bajo el puntero da la mitad que toca, y 0 fuera de las estrellas', () => {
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
    // El dedo no va recto: un poco por encima o por debajo sigue dentro.
    expect(notaEn(escala, 83, 90)).toBe(2)
    for (const [x, y] of [
      [9, 120],
      [251, 120],
      [83, 60],
      [83, 200],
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
      visits: {},
    })
  })
})
