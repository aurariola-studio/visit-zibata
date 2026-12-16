/**
 * Un negocio con edificio propio (data/geographic/conjuntos.json, `tipo: "local"`): un solo modelo, centrado en
 * `eje[0]` (el pin) y con el frente hacia `eje[1]`. Sus medidas son las del modelo. El estacionamiento y los jardines,
 * si los tiene, son del vecindario.
 *
 * El build falla si queda sobre una calle. Funciones puras: sin azar.
 */
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { type Conjunto, casco, distancia, muestras } from './conjuntos.ts'

const LIBRE_EDIFICIO = 1.5

export function disponerLocal(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[],
  modelo: number,
): Conjunto {
  const [centro, hacia] = eje
  const d = Math.hypot(hacia[0] - centro[0], hacia[1] - centro[1])
  const mira: Punto = [(hacia[0] - centro[0]) / d, (hacia[1] - centro[1]) / d]
  const largo = ANCHO_DE_MODELO[modelo] as number
  const fondo = FONDO_DE_MODELO[modelo] as number
  /** `t` metros a lo largo del frente y `f` hacia el frente, desde el centro. */
  const punto = (t: number, f: number): Punto => [
    centro[0] - t * mira[1] + f * mira[0],
    centro[1] + t * mira[0] + f * mira[1],
  ]
  const [x, y] = [largo / 2, fondo / 2]
  const anillo = [punto(x, -y), punto(x, y), punto(-x, y), punto(-x, -y), punto(x, -y)]
  if (muestras(anillo).some((q) => calles.some((c) => distancia(q, c) < LIBRE_EDIFICIO)))
    throw new Error(`local: el edificio queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  return {
    edificios: [
      {
        nombre: 'Local',
        anillo,
        altura: 2 * PISO,
        tono: 'B',
        modelo: 0,
        ala: { frente: punto(0, y), mira, largo, fondo },
      },
    ],
    suelos: [],
    pergolas: [],
    andadores: [],
    arboles: [],
    contorno: casco(anillo.slice(0, -1), 1),
  }
}
