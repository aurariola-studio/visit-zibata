/**
 * Los dos tótems del pasto junto a la Glorieta Discovery: el naranja a la izquierda y el morado a la derecha vistos desde
 * la glorieta. `eje` trae el sitio de cada uno, el naranja primero. Medidas de las fotos del propietario.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { ovalo } from './parque.ts'
import { piezasDeTotem, TOTEM_MORADO, TOTEM_NARANJA } from './totem.ts'

export function disponerTotemsDiscovery([naranja, morado]: readonly Punto[]): Conjunto {
  const [a, b] = [naranja as Punto, morado as Punto]
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
  return {
    edificios: [],
    suelos: [],
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas: [
      ...piezasDeTotem(a, TOTEM_NARANJA, 'naranja'),
      ...piezasDeTotem(b, TOTEM_MORADO, 'morado'),
    ],
    // Ni la retícula ni las demás pasadas siembran junto a un tótem.
    despejado: [a, b].map((c) => anillo(ovalo(c, 4, 4, 0, 16))),
    contorno: ovalo(a, 4, 4, 0, 16),
  }
}
