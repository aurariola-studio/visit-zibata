/**
 * Intercepta Zibatá y la planta de tratamiento de al lado (data/geographic/conjuntos.json, `tipo: "intercepta"` y
 * `tipo: "planta"`). Los dos comparten marco (a, b) en metros: el origen es la esquina poniente de la primera cancha,
 * `a` corre hacia el suroriente por la hilera de canchas y `b` hacia el nororiente, a lo largo de ellas. La calle de
 * acceso (OpenStreetMap 342410163) corre paralela a `a`, unos 14 m al sur de las canchas.
 *
 * Intercepta: las tres canchas de pádel son las que ya estaban dibujadas en volumenes-propios.json (de ahí salen su
 * posición y su medida); el club ocupa la huella de la caseta que había, el muro de entrada se estima delante del pin
 * del negocio y los ocho postes de luz van en los huecos entre canchas, según las fotos del propietario.
 *
 * Planta: el tanque de aireación y la caseta de control salen de huellas abiertas de Overture; el primer clarificador
 * va en la de un edificio que mide lo de un tanque redondo y el segundo es una estimación pegada al primero. Lo demás
 * de la planta no está modelado.
 */
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]

/** Modelos: 0 el muro con su portón, 1 un poste de luz, 2 el club y 3 un tramo liso del muro. */
const POSTES_A: readonly number[] = [-0.6, 9.7, 19.7, 30]
const EDIFICIOS_CLUB: readonly Pieza[] = [
  // El muro rodea todo el club, con el portón al frente, a la altura del pin del negocio.
  ['Muro de entrada', [0.7, -7.5, 21.7, -6.6], 'sur', 1, 0, 3.5],
  ['Muro sur poniente', [-9.3, -7.5, 0.7, -6.6], 'sur', 1, 3, 3.3],
  ['Muro sur oriente', [21.7, -7.5, 44, -6.6], 'sur', 2, 3, 3.3],
  ['Muro norte', [-9.3, 22, 44, 22.9], 'norte', 5, 3, 3.3],
  ['Muro poniente', [-9.3, -6.6, -8.4, 22], 'poniente', 3, 3, 3.3],
  ['Muro oriente', [43.1, -6.6, 44, 22], 'oriente', 3, 3, 3.3],
  ['Club', [31.9, -2, 42, 4.9], 'poniente', 1, 2, 5],
  // El brazo de cada poste se curva hacia las canchas.
  ...POSTES_A.flatMap((a, i): Pieza[] => [
    [`Poste sur ${i + 1}`, [a - 0.25, -1.45, a + 0.25, 0.05], 'sur', 1, 1, 8.6],
    [`Poste norte ${i + 1}`, [a - 0.25, 18.95, a + 0.25, 20.45], 'norte', 1, 1, 8.6],
  ]),
]
const SUELOS_CLUB: readonly Suelo[] = [
  // Grava con agaves en todo lo que no es cancha, patio ni andador, como en las fotos de la entrada.
  ['Grava poniente', [-8.5, -6.4, -1.8, 22], 'grava'],
  // La de la entrada va en tres piezas, para que ninguna mata caiga en el andador ni en el patio.
  ['Grava de la entrada poniente', [-1.8, -6.4, 12.4, -1.8], 'grava'],
  ['Grava de la entrada', [17.6, -6.4, 30, -1.8], 'grava'],
  ['Grava de la entrada oriente', [30, -6.4, 43.1, -4.1], 'grava'],
  ['Grava norte', [-1.8, 20.8, 43.1, 22], 'grava'],
  ['Grava oriente', [31.2, 6.5, 43.1, 20.8], 'grava'],
  ['Pasto alrededor de las canchas', [-1.8, -1.8, 31.2, 20.8], 'cesped'],
  ['Cancha 1', [0, 0, 9.5, 19], 'padel-azul'],
  ['Cancha 2', [9.95, 0, 19.45, 19], 'padel-azul'],
  ['Cancha 3', [19.9, 0, 29.4, 19], 'padel-azul'],
  ['Andador de la entrada', [13.2, -10.6, 16.8, -1.8], 'concreto'],
  ['Patio del club', [30.5, -3.5, 43.1, 6.5], 'concreto'],
]

export function disponerIntercepta(eje: Eje, calles: Calles = []): Conjunto {
  const conjunto = disponer(eje, calles, EDIFICIOS_CLUB, SUELOS_CLUB, [])
  for (const s of conjunto.suelos) if (s.superficie === 'grava') s.sinBorde = true
  return conjunto
}

/** Modelos: 0 el tanque de aireación, 1 el clarificador y 2 la caseta de control. */
const EDIFICIOS_PLANTA: readonly Pieza[] = [
  ['Tanque de aireación', [-47.8, -3.4, -29.8, 33.1], 'sur', 1, 0, 2.6],
  ['Clarificador 1', [-43.6, 53, -32.6, 64], 'sur', 1, 1, 5.5],
  ['Clarificador 2', [-43.6, 66, -32.6, 77], 'sur', 1, 1, 5.5],
  ['Caseta de control', [-54.1, 52.2, -45.7, 59.2], 'sur', 1, 2, 4.3],
]
const SUELOS_PLANTA: readonly Suelo[] = [
  ['Andador del tanque', [-50.5, -6.2, -27.1, 35.9], 'concreto'],
  ['Patio de grava', [-56, 49, -27.5, 80], 'asfalto'],
]

export const disponerPlanta = (eje: Eje, calles: Calles = []): Conjunto =>
  disponer(eje, calles, EDIFICIOS_PLANTA, SUELOS_PLANTA, [])
