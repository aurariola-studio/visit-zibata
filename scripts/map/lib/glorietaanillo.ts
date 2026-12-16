/**
 * La glorieta Anillo Verde, según la aérea y la foto del propietario y el contorno de OpenStreetMap (isla de 27,1 m).
 * Es una isla arbolada: un bordillo pálido, pasto y un bosquecillo denso de árboles de la lista aprobada que deja el
 * pasto a la vista por el sur, donde van un seto recortado y, detrás, cinco piedras de basalto con magueyes al pie.
 * Los anuncios de la foto no se modelan. Estimado: dónde cae cada árbol y el tamaño y la posición de las piedras y
 * el seto (la foto no dice de qué lado de la isla están).
 *
 * Marco: metros al oriente y al norte; los ángulos, en grados desde el este hacia el norte.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { arco, arroyo, seto } from './glorieta.ts'
import { en, ovalo } from './parque.ts'

export const RADIO_M = 27.1
const BORDILLO = [26.5, 27.1] as const
/** El tramo de la isla donde queda pasto a la vista: sin árboles, con el seto y el muro. */
const CLARO_G = [195, 245] as const
const ARBOLES = 56
const ANGULO_DE_ORO = 137.5
/** Los árboles se quedan a menos de esto del centro: su copa (hasta 3 m) no cruza el bordillo. */
const RADIO_DE_ARBOLES_M = 22
const ESPECIES = ['fresno', 'cazahuate', 'mezquite', 'pirul', 'fresno'] as const

export function disponerGlorietaAnillo(
  [o]: readonly Punto[],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const centro = o as Punto
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
  const suelos: Conjunto['suelos'] = []
  for (const mitad of arroyo(centro, calles, RADIO_M))
    suelos.push({
      nombre: 'Arroyo de la glorieta',
      anillo: anillo(mitad),
      superficie: 'asfalto',
      sinBorde: true,
    })
  for (const g of [0, 180])
    suelos.push({
      nombre: 'Bordillo de la isla',
      anillo: anillo(arco(centro, BORDILLO, g, g + 180)),
      superficie: 'concreto',
      sinBorde: true,
    })

  // Un bosquecillo en espiral de oro: parejo, sin hileras, y sin tocar el claro del sur.
  const sitios: Record<(typeof ESPECIES)[number], Punto[]> = {
    fresno: [],
    cazahuate: [],
    mezquite: [],
    pirul: [],
  }
  for (let k = 0; k < ARBOLES; k++) {
    const r = RADIO_DE_ARBOLES_M * Math.sqrt((k + 0.5) / ARBOLES)
    const g = (k * ANGULO_DE_ORO) % 360
    if (r > 10 && g > CLARO_G[0] && g < CLARO_G[1]) continue
    sitios[ESPECIES[k % ESPECIES.length] as (typeof ESPECIES)[number]].push(en(centro, g, r, 0))
  }

  // Las piedras de basalto: bloques sueltos de distinto tamaño, con magueyes al pie y el seto por delante.
  const piedra = ([g, r, a, b, giro, height]: readonly number[]) => ({
    anillo: anillo(
      ovalo(en(centro, g as number, r as number, 0), a as number, b as number, giro, 7),
    ),
    tipo: 'rocaosc' as const,
    base: 0,
    height: height as number,
  })
  const magueyes = [207, 211.5, 216, 220.5, 225].map((g) => en(centro, g, 18.8, 0))

  return {
    edificios: [],
    suelos,
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas: [
      [206, 17, 1.5, 1.1, 20, 1.3],
      [211, 16.6, 1.0, 0.8, 70, 0.8],
      [216, 17.2, 1.7, 1.2, 110, 1.8],
      [222, 16.8, 1.2, 0.9, 40, 1.0],
      [227, 17.1, 1.3, 1.0, 150, 1.5],
    ].map(piedra),
    // Toda la isla: ni la retícula ni las demás pasadas siembran aquí.
    despejado: [anillo(ovalo(centro, RADIO_M, RADIO_M, 0, 32))],
    plantas: [
      ...(Object.entries(sitios) as [(typeof ESPECIES)[number], Punto[]][]).map(
        ([especie, puntos]) => ({ especie, sitios: puntos }),
      ),
      { especie: 'salvia', sitios: seto(centro, [22, 22.9], 202, 236) },
      { especie: 'maguey', sitios: magueyes },
    ],
    contorno: ovalo(centro, 4, 4, 0, 12),
  }
}
