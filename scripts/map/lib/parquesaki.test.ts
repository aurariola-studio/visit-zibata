import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { puntoEnPoligono } from './casas.ts'
import { disponerParqueSaki } from './parquesaki.ts'
import { paths, readJson } from './paths.ts'

const { aLocal } = await import('../realismo/lib.ts')
type Anillos = { id: string; anillo: [number, number][] }[]
const propios = readJson<Record<'parques' | 'canchas' | 'pergolas', Anillos>>(
  paths.volumenesPropios,
)
const local = (anillo: [number, number][]): Punto[] => anillo.map(([lng, lat]) => aLocal(lng, lat))
const parque = local(propios.parques.find((p) => p.id === 'saki-parque')?.anillo ?? [])
const osm = readJson<{
  elements: { id: number; geometry?: { lat: number; lon: number }[] }[]
}>(paths.rawOsm).elements
const via = (id: number): Punto[] =>
  (osm.find((e) => e.id === id)?.geometry ?? []).map((p) => aLocal(p.lon, p.lat))
/** Circuito Tuna, Calle Tuna y el circuito del pádel que ya estaba en OpenStreetMap. */
const calles = [via(653803107), via(895510500)]
const circuito = via(654365613)

const conjunto = disponerParqueSaki()
/** Puntos cada 25 cm de una línea. */
const muestras = (linea: readonly Punto[]): Punto[] =>
  linea.slice(1).flatMap((q, i) => {
    const p = linea[i] as Punto
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25)
    return Array.from(
      { length: n + 1 },
      (_, k): Punto => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
    )
  })
const aLaLinea = (p: Punto, puntos: readonly Punto[]): number =>
  Math.min(...puntos.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))
const lineas = conjunto.andadores.map((a) => muestras(a.linea))
const andadores = lineas.flat()
const enCalle = calles.flatMap(muestras)
const punta = (a: { linea: Punto[] }): Punto[] => [a.linea[0] as Punto, a.linea.at(-1) as Punto]
const dentroDe = (p: Punto, anillo: readonly Punto[]): boolean =>
  puntoEnPoligono(p[0], p[1], anillo)
const pisa = (a: readonly Punto[], b: readonly Punto[]): boolean =>
  muestras(a).some((p) => dentroDe(p, b)) || muestras(b).some((p) => dentroDe(p, a))
const suelo = (nombre: string): Punto[] =>
  conjunto.suelos.find((s) => s.nombre === nombre)?.anillo ?? []
const canchas = propios.canchas
  .filter((c) => c.id.startsWith('saki'))
  .map((c) => ({ nombre: c.id, anillo: local(c.anillo) }))
const pergolas = [
  ...conjunto.pergolas.map((p) => ({ nombre: p.nombre, anillo: p.anillo })),
  ...propios.pergolas
    .filter((p) => p.id.startsWith('saki'))
    .map((p) => ({ nombre: p.id, anillo: local(p.anillo) })),
]
const quiosco = conjunto.contorno ?? []
/** Lo que ocupa su sitio y no comparte: canchas, pérgolas, quiosco, juegos, explanadas, pista y grava. */
const sitios = [
  ...canchas,
  ...pergolas,
  { nombre: 'quiosco', anillo: [...quiosco, quiosco[0] as Punto] },
  ...[
    'Espejo de agua',
    'Arenero de los juegos',
    'Explanada curva',
    'Explanada del oriente',
    'Andador de la pérgola curva',
    'Pista',
  ].map((nombre) => ({ nombre, anillo: suelo(nombre) })),
  ...conjunto.suelos.filter((s) => s.nombre === 'Grava'),
]

describe('Parque Saki', () => {
  it('todo cae dentro del contorno del parque', () => {
    expect(parque.length).toBeGreaterThan(10)
    const fuera = [...conjunto.suelos, ...(conjunto.elevadas ?? [])].filter(
      (p) => !p.anillo.every((q) => dentroDe(q, parque)),
    )
    expect(fuera.map((p) => ('nombre' in p ? p.nombre : `${p.tipo} ${p.anillo[0]}`))).toEqual([])
    const lejos = andadores.filter((p) => aLaLinea(p, enCalle) >= 6 && !dentroDe(p, parque))
    expect(lejos.length).toBe(0)
  })

  it('se entra desde la calle: la red no es una isla', () => {
    const desde = conjunto.andadores.filter((a) => punta(a).some((p) => aLaLinea(p, enCalle) < 8))
    expect(desde.map((a) => a.nombre)).toEqual(['Andador de las pérgolas', 'Entrada de la cebra'])
  })

  it('cada punta llega a otro andador o a un sitio', () => {
    const sueltas = conjunto.andadores.flatMap((a, i) =>
      punta(a)
        .filter(
          (p) =>
            aLaLinea(p, enCalle) >= 8 &&
            aLaLinea(p, circuito) >= 0.8 &&
            !lineas.some((l, j) => j !== i && aLaLinea(p, l) < 0.6) &&
            !sitios.some((s) => aLaLinea(p, muestras(s.anillo)) < 2),
        )
        .map((p) => `${a.nombre} ${p.map(Math.round)}`),
    )
    expect(sueltas).toEqual([])
  })

  it('dos andadores solo se tocan donde se unen', () => {
    const uniones = conjunto.andadores.flatMap(punta)
    const encima = conjunto.andadores.flatMap((a, i) =>
      conjunto.andadores
        .slice(i + 1)
        .flatMap((b, j) =>
          (lineas[i] as Punto[])
            .filter((p) => uniones.every((u) => Math.hypot(p[0] - u[0], p[1] - u[1]) > 7))
            .some((p) => aLaLinea(p, lineas[i + 1 + j] as Punto[]) < 3)
            ? [`${a.nombre} con ${b.nombre}`]
            : [],
        ),
    )
    expect(encima).toEqual([])
  })

  it('ningún andador pisa agua, canchas, pérgolas, quiosco, juegos ni jardines', () => {
    // Medio ancho de andador a cada lado. La pista y la pérgola curva sí se cruzan o se tocan de orilla.
    const chocan = sitios
      .filter((s) => !['Pista', 'Andador de la pérgola curva'].includes(s.nombre))
      .flatMap((s) =>
        conjunto.andadores.flatMap((a, i) => {
          const orilla = muestras(s.anillo)
          return (lineas[i] as Punto[]).some(
            (p) => dentroDe(p, s.anillo) && aLaLinea(p, orilla) > 1,
          )
            ? [`${a.nombre} en ${s.nombre}`]
            : []
        }),
      )
    expect(chocan).toEqual([])
  })

  it('ningún sitio se monta sobre otro', () => {
    const chocan = sitios.flatMap((a, i) =>
      sitios
        .slice(i + 1)
        .filter((b) => pisa(a.anillo, b.anillo))
        .map((b) => `${a.nombre} con ${b.nombre}`),
    )
    expect(chocan).toEqual([])
  })

  it('ni muros, mallas, mesas ni postes estorban un andador', () => {
    const pisados = (conjunto.elevadas ?? []).filter(
      (e) => e.base < 2 && andadores.some((p) => dentroDe(p, e.anillo)),
    )
    expect(pisados.map((e) => `${e.tipo} ${e.anillo[0]?.map(Math.round)}`)).toEqual([])
  })

  it('los árboles quedan en el parque, lejos de los andadores', () => {
    const sitiosDeArbol = (conjunto.plantas ?? []).flatMap((p) => p.sitios)
    expect(sitiosDeArbol.length).toBeGreaterThan(60)
    expect(sitiosDeArbol.filter((s) => !dentroDe(s, parque)).map((p) => p.map(Math.round))).toEqual(
      [],
    )
    expect(sitiosDeArbol.filter((s) => aLaLinea(s, andadores) < 2).length).toBe(0)
  })
})
