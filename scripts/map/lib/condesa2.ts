/**
 * Condesa II (data/geographic/conjuntos.json, `tipo: "condesa2"`): cinco torres de departamentos de cuatro pisos con
 * sus cajones, la caseta de entrada, la alberca y el muro. Marco (a, b) en metros desde la esquina sur del terreno:
 * `a` hacia el nororiente y `b` hacia el norponiente. El acomodo sale de las marcas del propietario de la guía; el
 * fondo de los bloques, la altura, la caseta y la alberca son estimados. Los tres modelos de casas que mandó quedan
 * para otro conjunto. No es la Plaza Condesa (`condesa.ts`), que es comercial.
 */
import {
  ANCHO_DE_CONDESA2,
  FONDO_DE_CONDESA2,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

const ALTURA = 4 * PISO + 0.5
const W = ANCHO_DE_CONDESA2
const F = FONDO_DE_CONDESA2
/** `n` módulos en fila a lo largo de `a`, con su fondo desde `b0`. */
const enA = (nombre: string, a0: number, b0: number, lado: 'sur' | 'norte', n: number): Pieza => [
  nombre,
  [a0, b0, a0 + n * W, b0 + F],
  lado,
  n,
  0,
  ALTURA,
]
/** Modelos: 0 el módulo de departamentos y 1 la caseta. */
const EDIFICIOS: readonly Pieza[] = [
  // La torre del surponiente, paralela a Xentric Zibatá, mira hacia adentro.
  ['Torre 1', [3.5, 7, 3.5 + F, 7 + 7 * W], 'oriente', 7, 0, ALTURA],
  enA('Torre 2', 40, 89.5, 'sur', 6),
  enA('Torre 3', 73.5, 60.3, 'norte', 4),
  enA('Torre 4', 75.5, 43.5, 'sur', 4),
  enA('Torre 5', 31, 9.5, 'norte', 6),
  ['Caseta', [121, 99, 135, 105.5], 'norte', 1, 1, 6],
]
/** Dos hileras espalda con espalda, en medio de la plaza de estacionamiento. */
const isla = (nombre: string, a0: number): Suelo[] => [
  [`${nombre} poniente`, [a0, 36, a0 + 5, 70], 'estacionamiento'],
  [`${nombre} oriente`, [a0 + 5, 36, a0 + 10, 70], 'estacionamiento'],
]
const SUELOS: readonly Suelo[] = [
  [
    'Calles',
    [
      [16, 20.5],
      [140, 20.5],
      [148, 30],
      [148, 40],
      [137, 43],
      [73.5, 43],
      [73.5, 71.8],
      [128, 71.8],
      [136, 76],
      [137, 101],
      [131, 110],
      [121, 110.5],
      [121, 89.2],
      [16, 89.2],
    ],
    'asfalto',
  ],
  ['Cajones de la torre 1', [16.5, 22, 21.5, 87], 'estacionamiento'],
  ['Cajones de la torre 2', [42, 83.5, 118, 88.5], 'estacionamiento'],
  ['Cajones de la torre 3', [76, 72.2, 125, 77.2], 'estacionamiento'],
  ['Cajones de la torre 4', [78, 37.8, 127, 42.8], 'estacionamiento'],
  ['Cajones de la torre 5', [33, 21, 139, 26], 'estacionamiento'],
  ...isla('Isla primera', 26),
  ...isla('Isla segunda', 45.5),
  ['Terraza de la alberca', [139.5, 45, 150, 61], 'concreto'],
  ['Alberca', [142, 47, 147.5, 58], 'agua'],
]
const fila = (b: number, a0: number, a1: number, paso: number): Punto[] =>
  Array.from({ length: Math.floor((a1 - a0) / paso) + 1 }, (_, k): Punto => [a0 + k * paso, b])
const ARBOLES: readonly Punto[] = [
  ...fila(4.5, 34, 106, 9),
  ...fila(103.5, 44, 112, 9.5),
  ...fila(57.4, 80, 124, 11),
  [141, 66],
  [147, 70],
  [152, 63],
  [141, 79],
  [146, 86],
  [139, 12],
  [133, 8],
]
/** El muro del terreno; se abre en la entrada, arriba, entre `a` 120,5 y 135,5. */
const MURO: readonly Punto[] = [
  [135.5, 106],
  [144.2, 106],
  [147.4, 101.4],
  [152.7, 91.2],
  [156.6, 80.1],
  [158.9, 68.3],
  [159.2, 62.7],
  [156.9, 46.2],
  [149.3, 19.8],
  [140.7, 8.4],
  [127.9, 0.4],
  [0.4, 0.4],
  [0.4, 106],
  [120.5, 106],
]

export const disponerCondesa2 = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => {
  const c = disponer(eje, calles, EDIFICIOS, SUELOS, ARBOLES, [[131, 47, 137, 59]])
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const aMundo = ([a, b]: Punto): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  return { ...c, muros: [MURO.map(aMundo)] }
}
