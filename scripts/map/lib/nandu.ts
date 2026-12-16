/**
 * Distrito Nandú (data/geographic/conjuntos.json, `tipo: "nandu"`): la plaza junto al Parque Nandú, una barra de unos 96
 * x 14 m con su estacionamiento al frente y al poniente. Detrás, del lado del parque, solo el sendero que ya había. Marco (a, b) en
 * metros desde la esquina surponiente del edificio: `a` a lo largo de la barra hacia el oriente y `b` hacia el parque. La
 * posición y el largo salen de las imágenes del propietario; el fondo, las alturas y las fachadas, de sus renders y
 * fotos de obra. El parque (canchas, pérgolas y senderos) sigue en `volumenes-propios.json`.
 */
import {
  ANCHO_DE_MURO_NANDU,
  ANCHO_DE_PORTAL_NANDU,
  FONDO_DE_NANDU,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

const ALTURA = 8.4
const LARGO = 96
/** `n` bahías en fila desde `a0` hasta `a1`, mirando a la calle. */
const tramo = (nombre: string, a0: number, a1: number, n: number, modelo: number): Pieza => [
  nombre,
  [a0, 0, a1, FONDO_DE_NANDU],
  'sur',
  n,
  modelo,
  ALTURA,
]
const PORTAL_A0 = 41.6
const PORTAL_A1 = PORTAL_A0 + ANCHO_DE_PORTAL_NANDU
/** Modelos: 0 bahía con galería, 1 bahía cerrada, 2 portal y 3 muro de remate. */
const EDIFICIOS: readonly Pieza[] = [
  tramo('Muro poniente', 0, ANCHO_DE_MURO_NANDU, 1, 3),
  tramo('Galería poniente', ANCHO_DE_MURO_NANDU, PORTAL_A0, 5, 0),
  tramo('Portal', PORTAL_A0, PORTAL_A1, 1, 2),
  tramo('Galería oriente', PORTAL_A1, 61.8, 1, 0),
  tramo('Celosías', 61.8, LARGO - ANCHO_DE_MURO_NANDU, 4, 1),
  tramo('Muro oriente', LARGO - ANCHO_DE_MURO_NANDU, LARGO, 1, 3),
]
const SUELOS: readonly Suelo[] = [
  // Un solo lote, el del poniente y el del frente, con su entrada junto al portal.
  [
    'Estacionamiento',
    [
      [-55, 10],
      [-58, 1],
      [-56, -3],
      [-46, -5],
      [-19, -10.5],
      [-4, -13],
      [40, -12],
      [40, -16],
      [47, -16],
      [47, -12],
      [95, -12],
      [95, -3],
      [-2, -3],
      [-2, 10],
    ],
    'estacionamiento',
    { rumbo: 0, accesos: [[43.5, -16]], alCalzada: true },
  ],
  ['Banqueta del frente', [0, -3, LARGO, 0], 'concreto'],
]
/** La hilera de la orilla de la calle, sin tapar la entrada. */
const ARBOLES: readonly Punto[] = [2, 10, 18, 26, 34, 54, 62, 70, 78, 86, 92].map(
  (a): Punto => [a, -15],
)

export const disponerNandu = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => disponer(eje, calles, EDIFICIOS, SUELOS, ARBOLES)
