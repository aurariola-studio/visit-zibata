import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { puntoEnPoligono } from './casas.ts'
import { disponerJamadi } from './jamadi.ts'
import { paths, readJson } from './paths.ts'

const osm = readJson<{
  elements: { id: number; geometry?: { lat: number; lon: number }[]; tags?: { highway?: string } }[]
}>(paths.rawOsm)
const { aLocal } = await import('../realismo/lib.ts')
const via = (id: number): Punto[] =>
  (osm.elements.find((e) => e.id === id)?.geometry ?? []).map((p) => aLocal(p.lon, p.lat))

const parque = via(653642251)
const conjunto = disponerJamadi()
const dentro = (p: Punto): boolean => puntoEnPoligono(p[0], p[1], parque)
const andadores = osm.elements
  .filter((e) => /^(footway|path|pedestrian|steps)$/.test(e.tags?.highway ?? ''))
  .map((e) => via(e.id))
  .filter((linea) => linea.some(dentro))
/** Puntos cada medio metro de una línea. */
const muestras = (linea: readonly Punto[]): Punto[] =>
  linea.slice(1).flatMap((q, i) => {
    const p = linea[i] as Punto
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5)
    return Array.from(
      { length: n },
      (_, k): Punto => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
    )
  })

describe('Parque Jamadí', () => {
  it('todo cae dentro del contorno del parque', () => {
    const fuera = [...conjunto.edificios, ...conjunto.suelos, ...(conjunto.elevadas ?? [])].filter(
      (p) => !p.anillo.every(dentro),
    )
    expect(fuera.map((p) => ('nombre' in p ? p.nombre : p.tipo))).toEqual([])
    expect((conjunto.plantas ?? []).flatMap((p) => p.sitios).every(dentro)).toBe(true)
  })

  it('la explanada no lleva gradas ni desniveles', () => {
    expect(
      (conjunto.elevadas ?? []).filter((e) => e.tipo === 'pasto' || e.tipo === 'mata'),
    ).toEqual([])
  })

  it('ni plazas, ni mesas, ni torres, ni edificios pisan un andador', () => {
    const solidos = [
      ...conjunto.edificios.map((e) => [e.nombre, e.anillo] as const),
      ...conjunto.suelos
        .filter((s) => s.nombre !== 'Ciclovía')
        .map((s) => [s.nombre, s.anillo] as const),
      ...(conjunto.elevadas ?? [])
        .filter((e) => ['piedra', 'malla-verde', 'pasto', 'mata', 'azul'].includes(e.tipo))
        .map((e) => [e.tipo, e.anillo] as const),
    ]
    const puntos = andadores.flatMap(muestras)
    // Las uniones propias tampoco, salvo la que llega a la explanada del anfiteatro.
    const uniones = conjunto.andadores.flatMap((a) => muestras(a.linea))
    const pisados = solidos
      .filter(([nombre, anillo]) =>
        [...puntos, ...(nombre === 'Escenario' ? [] : uniones)].some((p) =>
          puntoEnPoligono(p[0], p[1], anillo),
        ),
      )
      .map(([nombre]) => nombre)
    expect([...new Set(pisados)]).toEqual([])
  })

  it('ninguna planta puesta a mano queda sobre un andador', () => {
    const puntos = andadores.flatMap(muestras)
    const encima = (conjunto.plantas ?? [])
      .flatMap((p) => p.sitios)
      .filter((s) => puntos.some((p) => Math.hypot(p[0] - s[0], p[1] - s[1]) < 1.2))
    expect(encima.map((p) => p.map(Math.round))).toEqual([])
  })
})
