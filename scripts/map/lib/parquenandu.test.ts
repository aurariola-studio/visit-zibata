import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { puntoEnPoligono } from './casas.ts'
import { enParque } from './parque.ts'
import { disponerParqueNandu, HULE } from './parquenandu.ts'
import { paths, readJson } from './paths.ts'
import { conjuntosDispuestos } from './zonasConjuntos.ts'

const { aLocal } = await import('../realismo/lib.ts')
const propios = readJson<{ parques: { id: string; anillo: [number, number][] }[] }>(
  paths.volumenesPropios,
)
const parque = (propios.parques.find((p) => p.id === 'nandu-parque')?.anillo ?? []).map(
  ([lng, lat]) => aLocal(lng, lat),
)
const conjunto = disponerParqueNandu()
const dentro = (p: Punto): boolean => puntoEnPoligono(p[0], p[1], parque)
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
const andadores = conjunto.andadores.flatMap((a) => muestras(a.linea))

describe('Parque Nandú', () => {
  const aLaLinea = (p: Punto, linea: readonly Punto[]): number =>
    Math.min(...muestras(linea).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))
  // La calle residencial pegada al lado norte del parque.
  const calle = (
    readJson<{ elements: { id: number; geometry?: { lat: number; lon: number }[] }[] }>(
      paths.rawOsm,
    ).elements.find((e) => e.id === 1148749450)?.geometry ?? []
  ).map((p) => aLocal(p.lon, p.lat))

  it('todo cae dentro del contorno del parque', () => {
    const fuera = [...conjunto.suelos, ...(conjunto.elevadas ?? [])].filter(
      (p) => !p.anillo.every(dentro),
    )
    expect(fuera.map((p) => ('nombre' in p ? p.nombre : p.tipo))).toEqual([])
    // Las entradas salen lo justo para tocar la calle.
    expect(andadores.filter((p) => aLaLinea(p, calle) >= 5).every(dentro)).toBe(true)
  })

  const lineas = conjunto.andadores.map((a) => a.linea)
  const caja = (x0: number, y0: number, x1: number, y1: number): Punto[] =>
    (
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ] as Punto[]
    ).map(enParque)

  const cerrada = (l: readonly Punto[]): boolean =>
    Math.hypot(
      (l[0] as Punto)[0] - (l.at(-1) as Punto)[0],
      (l[0] as Punto)[1] - (l.at(-1) as Punto)[1],
    ) < 1e-7

  it('se entra por dos sitios desde la calle: la red no es una isla', () => {
    const desdeLaCalle = conjunto.andadores.filter((a) =>
      [a.linea[0] as Punto, a.linea.at(-1) as Punto].some((p) => aLaLinea(p, calle) < 8),
    )
    expect(desdeLaCalle.map((a) => a.nombre)).toEqual(['Entrada poniente', 'Entrada de la rotonda'])
  })

  it('cada punta llega a otro andador o a un sitio: cancha, pérgola, pabellón o calle', () => {
    const sitios = [
      caja(-1625, 1175, -1606, 1211), // básquetbol
      caja(-1644, 1183, -1634, 1203), // pádel 2
      caja(-1663, 1140, -1653, 1160), // pádel 3
      caja(-1522, 1178, -1509, 1186), // pérgola del oriente
      caja(-1600.7, 1174.5, -1584.7, 1184.5), // pabellón
    ]
    const cerca = (p: Punto): boolean =>
      sitios.some((s) =>
        muestras([...s, s[0] as Punto]).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2),
      )
    const sueltas = conjunto.andadores.flatMap((a, i) =>
      (cerrada(a.linea) ? [] : [a.linea[0] as Punto, a.linea.at(-1) as Punto])
        .filter(
          (p) =>
            !cerca(p) &&
            aLaLinea(p, calle) >= 8 &&
            !lineas.some((l, j) => j !== i && aLaLinea(p, l) < 0.6),
        )
        .map(() => a.nombre),
    )
    expect(sueltas).toEqual([])
  })

  it('dos andadores solo se tocan donde se unen: nada corre montado sobre otro', () => {
    const uniones = lineas.flatMap((l) => [l[0] as Punto, l.at(-1) as Punto])
    const encima = conjunto.andadores.flatMap((a, i) =>
      conjunto.andadores.slice(i + 1).flatMap((b) =>
        muestras(a.linea)
          .filter((p) => uniones.every((u) => Math.hypot(p[0] - u[0], p[1] - u[1]) > 7))
          .some((p) => aLaLinea(p, b.linea) < 3)
          ? [`${a.nombre} con ${b.nombre}`]
          : [],
      ),
    )
    expect(encima).toEqual([])
  })

  // La huella real de Distrito Nandú, con su eje propio y no con el del parque.
  const osm = readJson<{ elements: Parameters<typeof conjuntosDispuestos>[0] }>(paths.rawOsm)
  const distrito = conjuntosDispuestos(osm.elements).find((c) => c.zona.id === 'distrito-nandu')
  const delDistrito = [
    ...(distrito?.conjunto.edificios ?? []),
    ...(distrito?.conjunto.suelos ?? []),
  ].map((p) => p.anillo)
  const pisa = (a: readonly Punto[], b: readonly Punto[]): boolean =>
    muestras(a).some((p) => puntoEnPoligono(p[0], p[1], b)) ||
    muestras(b).some((p) => puntoEnPoligono(p[0], p[1], a))

  it('ninguno pasa por Distrito Nandú ni por el hule', () => {
    expect(delDistrito.length).toBeGreaterThan(2)
    const solidos = [...delDistrito, ...HULE.map((h) => h.map(enParque))]
    const dentroDe = andadores.filter((p) => solidos.some((s) => puntoEnPoligono(p[0], p[1], s)))
    expect(dentroDe.length).toBe(0)
  })

  it('Distrito Nandú no se monta sobre canchas, pérgolas ni piezas del parque, ni sobre la avenida', () => {
    const { canchas, pergolas } = readJson<
      Record<'canchas' | 'pergolas', { id: string; anillo: [number, number][] }[]>
    >(paths.volumenesPropios)
    const delParque = [
      ...[...canchas, ...pergolas]
        .filter((p) => p.id.startsWith('nandu'))
        .map((p) => p.anillo.map(([lng, lat]) => aLocal(lng, lat))),
      ...conjunto.suelos.map((s) => s.anillo),
      ...(conjunto.elevadas ?? []).map((e) => e.anillo),
    ]
    expect(delParque.length).toBeGreaterThan(5)
    expect(delDistrito.filter((d) => delParque.some((p) => pisa(d, p))).length).toBe(0)
    const avenidas = (
      osm.elements as readonly {
        geometry?: { lat: number; lon: number }[]
        tags?: { highway?: string }
      }[]
    )
      .filter((e) => e.tags?.highway === 'tertiary' && e.geometry)
      .flatMap((e) => muestras((e.geometry ?? []).map((p) => aLocal(p.lon, p.lat))))
    // Ni dentro ni a menos de media calzada de su eje. Solo los puntos cercanos: la red entera no cabe en el tiempo.
    const orillas = delDistrito.flatMap(muestras)
    const [xs, ys] = [orillas.map((q) => q[0]), orillas.map((q) => q[1])]
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const cercanas = avenidas.filter(
      ([x, y]) => x > x0 - 4 && x < x1 + 4 && y > y0 - 4 && y < y1 + 4,
    )
    expect(cercanas.length).toBeGreaterThan(0)
    const invadidas = cercanas.filter(
      (p) =>
        delDistrito.some((d) => puntoEnPoligono(p[0], p[1], d)) ||
        orillas.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.5),
    )
    expect(invadidas.length).toBe(0)
  })

  it('ni juegos, ni muros, ni mallas, ni reflectores pisan un andador', () => {
    const pisados = (conjunto.elevadas ?? []).filter((e) =>
      andadores.some((p) => puntoEnPoligono(p[0], p[1], e.anillo)),
    )
    expect(pisados.map((e) => `${e.tipo} ${e.anillo[0]?.map(Math.round)}`)).toEqual([])
  })

  it('ninguna planta puesta a mano queda sobre un andador', () => {
    const encima = (conjunto.plantas ?? [])
      .flatMap((p) => p.sitios)
      .filter((s) => andadores.some((p) => Math.hypot(p[0] - s[0], p[1] - s[1]) < 1.2))
    expect(encima.map((p) => p.map(Math.round))).toEqual([])
  })
})
