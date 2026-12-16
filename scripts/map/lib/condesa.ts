/**
 * Plaza Condesa (data/geographic/conjuntos.json, `tipo: "condesa"`). Marco (a, b) en metros: `a` corre a lo largo del
 * edificio, de la punta suroriente a la norponiente, y `b` se aleja de la avenida; el origen (`eje`) está sobre su
 * huella abierta. Es un edificio recto de 85 x 14 m: locales abajo y tres pisos de departamentos arriba, con el andador
 * y el jardín hacia la avenida. Empieza en a = 7 porque en a = 5 sube la calle de acceso de OpenStreetMap.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

/** Cuatro pisos de 3 m y el pretil. */
const ALTURA = 4 * PISO + 0.4
const BAHIA = 85 / 6
/** Modelos: 0 la bahía y 1 la de la punta, con su muro lateral. */
const EDIFICIO: readonly Pieza[] = [
  ['Punta', [7, -9, 7 + BAHIA, 5], 'sur', 1, 1, ALTURA],
  ['Locales', [7 + BAHIA, -9, 92, 5], 'sur', 5, 0, ALTURA],
]
const SUELOS: readonly Suelo[] = [
  ['Jardín del frente', [7, -19, 93, -11], 'cesped'],
  ['Andador de los locales', [7, -11, 93, -9], 'concreto'],
  ['Banqueta de atrás', [7, 5, 93, 7.5], 'concreto'],
  ['Jardín de atrás', [7, 7.5, 93, 11.5], 'cesped'],
]
// Espaciados para no tapar los locales. La franja es angosta y las copas grandes se descartan.
const ARBOLES: readonly Punto[] = Array.from({ length: 22 }, (_, k): Punto => [12 + k * 3.7, -14])

export const disponerCondesa = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => disponer(eje, calles, EDIFICIO, SUELOS, ARBOLES)
