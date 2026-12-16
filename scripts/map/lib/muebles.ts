/** El mobiliario de jardín que comparten el campus y los condominios: jardinera, banca y farol. */
import type { Punto } from './casas.ts'

export type Pieza = readonly [
  Punto[],
  'piedra' | 'mata' | 'madera' | 'farol' | 'portal',
  number,
  number,
]

/**
 * Las cajas de un mueble con centro en `o`: `t` corre a lo largo de la orilla y `n` apunta a donde mira. `cual` es 0 para
 * la jardinera, 1 para la banca y 2 para el farol.
 */
export function mueble(o: Punto, t: Punto, n: Punto, cual: number): Pieza[] {
  // Una caja de `ancho` a lo largo de la orilla por `fondo`, corrida `mete` metros hacia donde mira.
  const caja = (
    ancho: number,
    fondo: number,
    tipo: Pieza[1],
    desde: number,
    hasta: number,
    mete = 0,
  ): Pieza => {
    const esquina = (x: number, y: number): Punto => [
      o[0] + t[0] * x + n[0] * (y + mete),
      o[1] + t[1] * x + n[1] * (y + mete),
    ]
    const [w, h] = [ancho / 2, fondo / 2]
    return [[esquina(-w, -h), esquina(w, -h), esquina(w, h), esquina(-w, h)], tipo, desde, hasta]
  }
  if (cual === 0) return [caja(2.6, 1, 'piedra', 0, 0.55), caja(2.3, 0.75, 'mata', 0.55, 1.05)]
  if (cual === 1)
    return [
      caja(2.2, 0.55, 'madera', 0.3, 0.55),
      caja(0.25, 0.5, 'farol', 0, 0.3),
      caja(2.2, 0.12, 'madera', 0.55, 1, -0.22),
    ]
  return [caja(0.22, 0.22, 'farol', 0, 4), caja(0.7, 0.45, 'portal', 4, 4.3)]
}
