/**
 * La Glorieta Discovery y su tótem amarillo: guarnición, pasto, dos pares de setos de matas en arco con su muro blanco y
 * sus macetas, el macizo de bugambilias (matas verdes con la flor encima), la fuente y, en medio, el tótem. La disposición sale de la foto de dron del
 * propietario y el radio de OpenStreetMap; que los arcos queden al norte y al sur es una suposición.
 *
 * El tótem son dos placas cruzadas hechas de cajas apiladas (tres bloques arriba y tres rombos abajo), así que viaja
 * en las teselas y no pesa en el código del mapa.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { arco, arroyo, seto } from './glorieta.ts'
import { en, ovalo, type Pieza, rocas } from './parque.ts'
import { piezasDeTotem, TOTEM_AMARILLO } from './totem.ts'

export const RADIO_M = 26.6
/** Radios de dentro y de fuera de cada seto y de su muro, que va por el lado de la calle. */
const SETOS = [
  { seto: [19, 21], muro: [21, 21.4] },
  { seto: [14.6, 16.4], muro: [16.4, 16.8] },
] as const
const FLORES = [4.6, 10.6] as const
/** El par del sur y el del norte, cada uno de 144 grados. */
const PARES = [270, 90] as const
const MEDIO_PAR = 72

export function disponerGlorietaDiscovery(
  [o]: readonly Punto[],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const centro = o as Punto
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const piso = (
    nombre: string,
    p: readonly Punto[],
    superficie: 'asfalto' | 'concreto' | 'agua' | 'tierra',
  ): void => {
    suelos.push({ nombre, anillo: anillo(p), superficie, sinBorde: true })
  }
  const pieza = (...[p, tipo, base, height]: Pieza): void => {
    elevadas.push({ anillo: anillo(p), tipo, base, height })
  }

  for (const mitad of arroyo(centro, calles, RADIO_M))
    piso('Arroyo de la glorieta', mitad, 'asfalto')
  for (const g of [0, 180]) piso('Guarnición', arco(centro, [26, RADIO_M], g, g + 180), 'concreto')

  const salvia: Punto[] = []
  const agaves: Punto[] = []
  for (const g of PARES) {
    const [g0, g1] = [g - MEDIO_PAR, g + MEDIO_PAR]
    for (const { seto: radios, muro } of SETOS) {
      // El seto son matas; solo el muro blanco de su lado de la calle es una pieza.
      salvia.push(...seto(centro, radios, g0, g1))
      pieza(arco(centro, muro, g0, g1), 'concreto', 0, 0.45)
    }
    pieza(arco(centro, [FLORES[1], FLORES[1] + 0.4], g0, g1), 'concreto', 0, 0.45)
    // Las macetas en las puntas de cada muro: pedestal de piedra, maceta blanca y su agave, que brota por arriba.
    for (const r of [SETOS[0].muro[0] + 0.2, SETOS[1].muro[0] + 0.2, FLORES[1] + 0.2])
      for (const punta of [g0 - 3, g1 + 3]) {
        const p = en(centro, punta, r, 0)
        pieza(ovalo(p, 0.75, 0.75, 0, 8), 'piedra', 0, 0.5)
        pieza(ovalo(p, 0.6, 0.6, 0, 8), 'reja', 0.5, 0.9)
        agaves.push(p)
      }
  }
  // Las rocas, en los huecos del oriente y del poniente, lejos de las macetas.
  for (const [g, r] of [
    [180, 13.5],
    [180, 23.5],
    [0, 19],
  ] as const)
    for (const roca of rocas(en(centro, g, r, 0))) pieza(...roca)

  // El macizo: tierra y bugambilias en anillos, tan juntas que se leen como una sola mancha.
  for (const g of [0, 180]) piso('Macizo', arco(centro, FLORES, g, g + 180), 'tierra')
  const sitiosDelMacizo = [5.6, 6.6, 7.6, 8.6, 9.6].flatMap((r, i) => {
    const n = Math.floor((2 * Math.PI * r) / 1)
    return Array.from({ length: n }, (_, k) =>
      en(centro, ((k + (i % 2) / 2) * 360) / n, r + 0.12 * Math.sin(k * 2.4 + i), 0),
    )
  })

  // La fuente y el pie del tótem.
  piso('Fuente', ovalo(centro, FLORES[0], FLORES[0], 0, 32), 'agua')
  for (const g of [0, 180])
    pieza(arco(centro, [FLORES[0] - 0.35, FLORES[0]], g, g + 180), 'piedra', 0, 0.45)
  pieza(ovalo(centro, 1.6, 1.6, 0, 16), 'piedra', 0, 0.4)
  elevadas.push(...piezasDeTotem(centro, TOTEM_AMARILLO, 'amarillo'))

  return {
    edificios: [],
    suelos,
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas,
    // Toda la isla: ni la retícula ni las demás pasadas siembran aquí.
    despejado: [anillo(ovalo(centro, RADIO_M, RADIO_M, 0, 32))],
    plantas: [
      { especie: 'salvia', sitios: salvia },
      { especie: 'bugambilia', sitios: sitiosDelMacizo },
      { especie: 'maguey', sitios: agaves },
    ],
    contorno: ovalo(centro, FLORES[0], FLORES[0], 0, 16),
  }
}
