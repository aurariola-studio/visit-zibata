/**
 * Las pérgolas (volumenes-propios.json, `pergolas`): una losa de listones oscura levantada sobre columnas de piedra.
 * Salen del rectángulo de la pérgola al preparar el mapa y viajan en las teselas como extrusiones nativas con
 * base y altura propias: el motor de edificios del realismo no admite piezas elevadas.
 */
import type { Feature, Polygon, Position } from 'geojson'
import { roundPositions } from './geo.ts'

const METROS_POR_GRADO = 111_320
/** Lo que mide el lado de una columna, en metros. */
const COLUMNA_M = 0.6
/** Distancia máxima entre columnas a lo largo de la pérgola. */
const SEPARACION_M = 4.5
export const ALTO_COLUMNA = 2.6
export const ALTO_LOSA = 3.0

type Punto = [number, number]
export type PiezaDePergola = Feature<
  Polygon,
  { tipo: 'losa' | 'lona' | 'columna'; base: number; height: number }
>

/**
 * La losa y las columnas de una pérgola rectangular (cuatro esquinas); otra forma no lleva piezas. Con `lona` es una
 * velaria de estacionamiento, con cubierta delgada y gris que vuela desde una sola línea de columnas, la de la orilla
 * que une los dos primeros puntos del anillo.
 */
export function piezasDePergola(anillo: Position[], lona = false): PiezaDePergola[] {
  const esquinas = anillo.slice(0, -1)
  if (esquinas.length !== 4) return []
  const lng0 = esquinas.reduce((s, p) => s + (p[0] ?? 0) / 4, 0)
  const lat0 = esquinas.reduce((s, p) => s + (p[1] ?? 0) / 4, 0)
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const m = esquinas.map(
    (p): Punto => [((p[0] ?? 0) - lng0) * porLng, ((p[1] ?? 0) - lat0) * METROS_POR_GRADO],
  )
  const lado = (i: number): Punto => {
    const [p, q] = [m[i] as Punto, m[(i + 1) % 4] as Punto]
    return [q[0] - p[0], q[1] - p[1]]
  }
  const [primero, segundo] = [lado(0), lado(1)]
  const largo = Math.hypot(...primero) >= Math.hypot(...segundo) ? primero : segundo
  const a = Math.max(Math.hypot(...primero), Math.hypot(...segundo)) / 2
  const b = Math.min(Math.hypot(...primero), Math.hypot(...segundo)) / 2
  const [ux, uy] = [largo[0] / (2 * a), largo[1] / (2 * a)]
  const aLngLat = ([u, v]: Punto): Position => [
    lng0 + (u * ux - v * uy) / porLng,
    lat0 + (u * uy + v * ux) / METROS_POR_GRADO,
  ]
  const caja = (cu: number, cv: number, medio: Punto): Position[] =>
    roundPositions(
      [
        [cu - medio[0], cv - medio[1]],
        [cu + medio[0], cv - medio[1]],
        [cu + medio[0], cv + medio[1]],
        [cu - medio[0], cv + medio[1]],
        [cu - medio[0], cv - medio[1]],
      ].map((p) => aLngLat(p as Punto)),
    )
  const pieza = (
    tipo: 'losa' | 'lona' | 'columna',
    base: number,
    height: number,
    ring: Position[],
  ): PiezaDePergola => ({
    type: 'Feature',
    properties: { tipo, base, height },
    geometry: { type: 'Polygon', coordinates: [ring] },
  })
  const cubierta = lona ? 'lona' : 'losa'
  /** Donde empieza la cubierta es donde terminan las columnas. */
  const apoyo = lona ? ALTO_LOSA - 0.15 : ALTO_COLUMNA
  const salida = [pieza(cubierta, apoyo, ALTO_LOSA, caja(0, 0, [a, b]))]
  const hileras = Math.max(2, Math.ceil((2 * a - 2 * COLUMNA_M) / SEPARACION_M) + 1)
  const orilla = b - COLUMNA_M
  const traves = ([x, y]: Punto): number => y * ux - x * uy
  const lados = lona
    ? [Math.sign(traves(m[0] as Punto) + traves(m[1] as Punto)) * orilla]
    : [-orilla, orilla]
  for (let k = 0; k < hileras; k++) {
    const u = -a + COLUMNA_M + (k * (2 * a - 2 * COLUMNA_M)) / (hileras - 1)
    for (const v of lados) {
      salida.push(pieza('columna', 0, apoyo, caja(u, v, [COLUMNA_M / 2, COLUMNA_M / 2])))
    }
  }
  return salida
}
