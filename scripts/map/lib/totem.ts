/**
 * Los tótems de Zibatá: una asta con bloques y rombos, de 15 m (la altura de todas las esculturas). Son dos placas
 * cruzadas hechas de cajas apiladas, así que viajan en las teselas y no pesan en el código del mapa. Las bandas van de
 * abajo arriba, [desde, hasta, medio ancho], y salen de las fotos del propietario (no hay plano).
 */
import { ALTURA_ESCULTURA_M } from '../../../src/features/map/realismo/escultura.ts'
import type { Punto } from './casas.ts'

export type Banda = readonly [number, number, number]

export const ASTA = 0.64
export const BLOQUE = 1.26

/** Un rombo escalonado en ocho: ancho de asta en las puntas y de bloque en el medio. */
export const rombo = (desde: number, hasta: number): Banda[] =>
  Array.from({ length: 8 }, (_, i) => {
    const t = (i + 0.5) / 8
    const paso = (hasta - desde) / 8
    return [
      desde + i * paso,
      desde + (i + 1) * paso,
      ASTA + (BLOQUE - ASTA) * (1 - Math.abs(2 * t - 1)),
    ]
  })

/** Un diente de sierra escalonado en seis: ancho de bloque arriba y de asta abajo. */
export const diente = (desde: number, hasta: number): Banda[] =>
  Array.from({ length: 6 }, (_, i) => {
    const paso = (hasta - desde) / 6
    return [desde + i * paso, desde + (i + 1) * paso, ASTA + ((BLOQUE - ASTA) * (i + 0.5)) / 6]
  })

export const TOTEM_AMARILLO: readonly Banda[] = [
  [0, 1.57, ASTA],
  ...rombo(1.57, 3.01),
  ...rombo(3.01, 4.34),
  ...rombo(4.34, 5.91),
  [5.91, 6.53, ASTA],
  [6.53, 8.6, BLOQUE],
  [8.6, 9.38, ASTA],
  [9.38, 11.49, BLOQUE],
  [11.49, 12.19, ASTA],
  [12.19, 15, BLOQUE],
]

/** Abajo cuatro dientes de sierra, un bloque ancho, dos bloques chicos en el asta y arriba un bloque con su remate. */
export const TOTEM_NARANJA: readonly Banda[] = [
  [0, 1.7, ASTA],
  ...[0, 1, 2, 3].flatMap((i) => diente(1.7 + i * 1.175, 2.875 + i * 1.175)),
  [6.4, 8.6, BLOQUE],
  [8.6, 9.4, ASTA],
  [9.4, 10.2, 0.95],
  [10.2, 11, ASTA],
  [11, 11.8, 0.95],
  [11.8, 12.4, ASTA],
  [12.4, 14.3, BLOQUE],
  [14.3, 15, 0.8],
]

/** Asta, bloque, dos rombos, bloque, dos rombos y un remate de bloque. */
export const TOTEM_MORADO: readonly Banda[] = [
  [0, 1.8, ASTA],
  [1.8, 3.9, BLOQUE],
  [3.9, 4.9, ASTA],
  ...rombo(4.9, 6.35),
  ...rombo(6.35, 7.8),
  [7.8, 8.3, ASTA],
  [8.3, 10.4, BLOQUE],
  [10.4, 11.2, ASTA],
  ...rombo(11.2, 12.5),
  ...rombo(12.5, 13.8),
  [13.8, 15, 1],
]

/** La planta de dos placas cruzadas de medio ancho `a`. */
export function cruz(o: Punto, a: number): Punto[] {
  const e = 0.22
  return (
    [
      [e, e],
      [a, e],
      [a, -e],
      [e, -e],
      [e, -a],
      [-e, -a],
      [-e, -e],
      [-a, -e],
      [-a, e],
      [-e, e],
      [-e, a],
      [e, a],
    ] as const
  ).map(([x, y]) => [o[0] + x, o[1] + y])
}

/** Las piezas de un tótem en `centro`, escaladas a la altura de las esculturas. */
export function piezasDeTotem(
  centro: Punto,
  bandas: readonly Banda[],
  tipo: 'amarillo' | 'naranja' | 'morado',
): { anillo: Punto[]; tipo: typeof tipo; base: number; height: number }[] {
  const escala = ALTURA_ESCULTURA_M / 15
  return bandas.map(([desde, hasta, a]) => {
    const p = cruz(centro, a * escala)
    return { anillo: [...p, p[0] as Punto], tipo, base: desde * escala, height: hasta * escala }
  })
}
