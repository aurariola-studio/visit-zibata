/**
 * Instituto Andersen, escuela confirmada y en obra a la derecha de Intercepta. Todavía no hay planos ni huellas: solo el
 * terreno, un rectángulo de unos 38 x 77 m, junto al club y frente a la avenida, que se pinta como obra y queda cercado
 * (lib/cercas.ts). El marco (a, b) en metros tiene el origen en la esquina del lado de la avenida más cercana al club,
 *  corre al sureste (a lo largo de la avenida) y  al noreste.
 */
import { disponer } from './centro.ts'
import type { Conjunto } from './conjuntos.ts'

type Punto = [number, number]

/** Largo (sobre `a`) y ancho (sobre `b`) del terreno: una estimación, a falta de los linderos. */
export const TERRENO_DE_ANDERSEN = { largo: 38, ancho: 77 } as const

export function disponerAndersen(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const { largo, ancho } = TERRENO_DE_ANDERSEN
  const c = disponer(eje, calles, [], [['Terreno de obra', [0, 0, largo, ancho], 'obra']], [])
  const terreno = c.suelos[0]?.anillo.slice(0, -1)
  return terreno ? { ...c, contorno: terreno } : c
}
