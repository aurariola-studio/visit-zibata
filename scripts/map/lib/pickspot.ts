/**
 * PickSpot (data/geographic/conjuntos.json, `tipo: "pickspot"`). Marco (a, b) en metros: `a` corre por la avenida hacia
 * el norponiente y `b` se aleja de ella, desde la esquina que da a la avenida (`eje`). Según el propietario, de oriente
 * a poniente: su estacionamiento, casi pegado al BBVA, un baldío y el club, con la zona de foodtrucks atrás. El club
 * son cuatro canchas de pickleball y dos contenedores azules en la entrada. Es una disposición estimada.
 */
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

/** Modelos: 0 la entrada (los dos contenedores y la cerca), 1 Trompochtitlán, con su terraza, y 2 el foodtruck blanco. */
const EDIFICIOS: readonly Pieza[] = [
  ['Contenedores de la entrada', [-4, -10, 23.7, -7.6], 'sur', 1, 0, 3],
  // En el pin de su ficha.
  ['Trompochtitlán', [-44, 44.8, -38, 47.2], 'sur', 1, 1, 3],
  ['Foodtruck 1', [-30, 54, -24, 56.4], 'sur', 1, 2, 3],
  ['Foodtruck 2', [-17, 45, -11, 47.4], 'sur', 1, 2, 3],
  ['Foodtruck 3', [3, 54, 9, 56.4], 'sur', 1, 2, 3],
  ['Foodtruck 4', [17, 43, 19.4, 49], 'poniente', 1, 2, 3],
]
/** La esquina de cada cancha de 6,1 x 13,4 m, con el largo hacia el fondo. */
const CANCHAS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [11.4, 0],
  [-1, 17.4],
  [11.4, 17.4],
]
const SUELOS: readonly Suelo[] = [
  ['Estacionamiento', [-80, -18, -56, 22], 'asfalto'],
  ['Entrada del estacionamiento', [-72, -31, -64, -18], 'asfalto'],
  ['Cajones junto al banco', [-79, -15, -74, 19], 'estacionamiento'],
  ['Cajones junto al baldío', [-62, -15, -57, 19], 'estacionamiento'],
  ['Baldío', [-56, -18, -5, 36], 'tierra'],
  ['Banqueta del frente', [-5, -20, 24, -5], 'concreto'],
  ['Piso de las canchas', [-5, -5, 22, 36], 'cesped'],
  ['Zona de foodtrucks', [-48, 36, 24, 64], 'concreto'],
  ...CANCHAS.flatMap(([a, b], i): Suelo[] => [
    [`Cancha ${i + 1}`, [a, b, a + 6.1, b + 13.4], 'pickleball'],
    // La zona de no volea, de otro color, a 2,13 m de cada lado de la red.
    [`Cocina ${i + 1}`, [a, b + 4.57, a + 6.1, b + 8.83], 'pista'],
  ]),
]

export const disponerPickspot = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => disponer(eje, calles, EDIFICIOS, SUELOS, [])
