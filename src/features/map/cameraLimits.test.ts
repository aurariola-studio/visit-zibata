import { LngLat, type Map as MapLibreMap, Point } from 'maplibre-gl'
import { describe, expect, it, vi } from 'vitest'
import { installCameraLimits } from './cameraLimits.ts'

// Lo que hace la transformación real sin tamaño: proyecta a NaN, y LngLat lanza al construirse con NaN.
const transform = {
  setMinZoom() {},
  setMaxZoom() {},
  setMinPitch() {},
  setMaxPitch() {},
  resize() {},
  setPadding() {},
  setBearing() {},
  setCenter() {},
  setZoom() {},
  setPitch() {},
  locationToScreenPoint: () => new Point(Number.NaN, Number.NaN),
  screenPointToLocation: (p: Point) => new LngLat(p.x, p.y),
}
vi.mock('./internals.ts', async (original) => ({
  ...(await original<typeof import('./internals.ts')>()),
  cameraTransform: () => transform,
}))

function instalar(ancho: number, alto: number) {
  const eventos = new Map<string, Array<() => void>>()
  const map = {
    getContainer: () => ({ clientWidth: ancho, clientHeight: alto, dataset: {} }),
    isMoving: () => false,
    getBearing: () => 0,
    getPitch: () => 50,
    getZoom: () => 15,
    getCenter: () => ({ lng: -100.33, lat: 20.68 }),
    getMaxPitch: () => 62,
    setMaxPitch: vi.fn(),
    setMinZoom: vi.fn(),
    on: (nombre: string, fn: () => void) =>
      eventos.set(nombre, [...(eventos.get(nombre) ?? []), fn]),
    off: () => {},
  }
  const constraint = { suspend: vi.fn(), setAnchor: vi.fn() }
  installCameraLimits(
    map as unknown as MapLibreMap,
    {
      type: 'Polygon',
      coordinates: [
        [
          [-100.34, 20.67],
          [-100.32, 20.69],
          [-100.34, 20.67],
        ],
      ],
    },
    constraint as never,
    () => ({ top: 100, bottom: 60, left: 0, right: 0 }),
  )
  const disparar = (nombre: string) => {
    for (const fn of eventos.get(nombre) ?? []) fn()
  }
  return { map, constraint, disparar }
}

describe('límites de cámara', () => {
  it('sin tamaño no toca el alejamiento ni la inclinación', () => {
    const { map, disparar } = instalar(0, 0)
    expect(() => disparar('idle')).not.toThrow()
    disparar('resize')
    expect(map.setMinZoom).not.toHaveBeenCalled()
    expect(map.setMaxPitch).not.toHaveBeenCalled()
  })

  it('si el encuadre sale sin números, lo deja como estaba y suelta la restricción', () => {
    const { map, constraint, disparar } = instalar(800, 600)
    expect(() => disparar('idle')).not.toThrow()
    expect(map.setMinZoom).not.toHaveBeenCalled()
    expect(constraint.suspend).toHaveBeenLastCalledWith(false)
  })
})
