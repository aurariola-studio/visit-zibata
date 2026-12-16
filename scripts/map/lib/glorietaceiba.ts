/**
 * La Glorieta Ceiba, según la aérea y la panorámica del propietario y el radio de OpenStreetMap. De fuera hacia dentro:
 * un muro bajo de piedra volcánica con la banqueta por dentro, una franja de pasto con dos árboles (la aérea muestra ahí
 * setos en zigzag que no se modelaron), el anillo de concreto, cuatro canteros con su muro de piedra y sus setos (amarillos por los bordes, verdes por el
 * medio, con algo de bugambilia), el anillo del centro y la plaza de la fuente, seca. Cuatro caminos radiales cruzan todo
 * de la plaza a la banqueta. El giro de los caminos y las alturas son estimadas.
 *
 * Marco: metros al oriente y al norte; los ángulos, en grados desde el este hacia el norte.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { arco, arroyo } from './glorieta.ts'
import { en, ovalo, rad, tramo } from './parque.ts'

export const RADIO_M = 26.6
export const ANCHO_DEL_CAMINO_M = 2
/** Hacia dónde sale cada camino radial. */
export const CAMINOS_G = [74, 164, 254, 344] as const
const BANQUETA = [24.2, 25.8] as const
const MURO = [25.8, 26.5] as const
const PLAZA_M = 9.2
/** El radio del agua de la fuente pequeña del centro. */
const FUENTE_M = 0.9
const ANILLO_INTERIOR = [9.2, 10.9] as const
const ANILLO_EXTERIOR = [16.2, 17.8] as const
/** Cada cantero va del anillo interior al exterior, con un muro de 0,45 m por los cuatro lados. */
const CANTERO = [10.9, 16.2] as const
const GROSOR_DEL_MURO_M = 0.45
/** A cuánto del eje de un camino corre el centro del muro de un cantero. */
const MURO_A_M = ANCHO_DEL_CAMINO_M / 2 + GROSOR_DEL_MURO_M / 2
const PASO_DE_MATAS_M = 1.2
/** Radio de cada hilera del cantero y su especie: amarillas por los bordes, verdes por el medio. */
const HILERAS = [
  [15.2, 'tronadora'],
  [14, 'salvia'],
  [12.9, 'salvia'],
  [11.9, 'tronadora'],
] as const

/** Los grados que ocupa a la altura de `r` una franja de `m` metros a un lado del eje de un camino. */
const gradosDe = (m: number, r: number): number => (Math.asin(Math.min(1, m / r)) * 180) / Math.PI

/** Cada par de caminos vecinos, como [grados del primero, grados del segundo] (el segundo siempre mayor). */
const PARES = CAMINOS_G.map((g, i): [number, number] => [
  g,
  (CAMINOS_G[(i + 1) % CAMINOS_G.length] as number) + (i === CAMINOS_G.length - 1 ? 360 : 0),
])

/** Un sector de aro entre dos caminos, a `m` metros de cada eje. Las puntas siguen los lados rectos del muro. */
function sector(
  [dentro, fuera]: readonly [number, number],
  [ga, gb]: [number, number],
  m: number,
): Punto[] {
  const centro: Punto = [0, 0]
  const lado = (r: number): [number, number] => [ga + gradosDe(m, r), gb - gradosDe(m, r)]
  const puntos = (r: number): Punto[] => {
    const [g0, g1] = lado(r)
    const n = Math.max(2, Math.ceil((g1 - g0) / 6))
    return Array.from({ length: n + 1 }, (_, i) => en(centro, g0 + ((g1 - g0) * i) / n, r, 0))
  }
  return [...puntos(fuera), ...puntos(dentro).reverse()]
}

export function disponerGlorietaCeiba(
  [o]: readonly Punto[],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const centro = o as Punto
  const mover = ([x, y]: Punto): Punto => [centro[0] + x, centro[1] + y]
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const piso = (
    nombre: string,
    p: readonly Punto[],
    superficie: 'asfalto' | 'concreto' | 'tierra' | 'agua',
  ): void => {
    suelos.push({
      nombre,
      anillo: anillo(p),
      superficie,
      sinBorde: true,
      ...(superficie === 'concreto' ? { losas: true as const } : {}),
    })
  }
  const muro = (p: readonly Punto[], base = 0, height = 0.5): void => {
    elevadas.push({ anillo: anillo(p), tipo: 'rocaosc', base, height })
  }

  for (const mitad of arroyo(centro, calles, RADIO_M))
    piso('Arroyo de la glorieta', mitad, 'asfalto')
  for (const [nombre, radios] of [
    ['Banqueta de la glorieta', BANQUETA],
    ['Anillo exterior', ANILLO_EXTERIOR],
    ['Anillo interior', ANILLO_INTERIOR],
  ] as const)
    for (const g of [0, 180]) piso(nombre, arco(centro, radios, g, g + 180), 'concreto')
  piso('Plaza de la fuente', ovalo(centro, PLAZA_M, PLAZA_M, 0, 32), 'concreto')
  for (const g of CAMINOS_G)
    piso(
      'Camino radial',
      tramo(
        en(centro, g, ANILLO_INTERIOR[0], 0),
        en(centro, g, BANQUETA[1], 0),
        ANCHO_DEL_CAMINO_M,
      ),
      'concreto',
    )

  // El borde de la fuente y el muro de la isla, que se abre donde pasan los caminos.
  for (const g of [0, 180])
    elevadas.push({
      anillo: anillo(arco(centro, [PLAZA_M - 0.3, PLAZA_M], g, g + 180)),
      tipo: 'piedra',
      base: 0,
      height: 0.3,
    })
  // El punto de en medio: una fuente pequeña, con su brocal de piedra y un surtidor al centro.
  piso('Fuente', ovalo(centro, FUENTE_M, FUENTE_M, 0, 16), 'agua')
  for (const g of [0, 180])
    elevadas.push({
      anillo: anillo(arco(centro, [FUENTE_M, FUENTE_M + 0.4], g, g + 180)),
      tipo: 'piedra',
      base: 0,
      height: 0.35,
    })
  elevadas.push({
    anillo: anillo(ovalo(centro, 0.14, 0.14, 0, 8)),
    tipo: 'piedra',
    base: 0,
    height: 0.8,
  })
  for (const [ga, gb] of PARES) {
    const h = gradosDe(ANCHO_DEL_CAMINO_M / 2 + 0.3, MURO[1])
    muro(arco(centro, MURO, ga + h, gb - h), 0, 0.55)
  }

  const sitios = { tronadora: [] as Punto[], salvia: [] as Punto[], bugambilia: [] as Punto[] }
  for (const par of PARES) {
    const [ga, gb] = par
    piso('Cantero', sector(CANTERO, par, MURO_A_M).map(mover), 'tierra')
    // El muro de piedra por los cuatro lados: dos arcos y dos rectas paralelas a los caminos.
    for (const radios of [
      [CANTERO[1] - GROSOR_DEL_MURO_M, CANTERO[1]],
      [CANTERO[0], CANTERO[0] + GROSOR_DEL_MURO_M],
    ] as const)
      muro(sector(radios, par, MURO_A_M).map(mover))
    for (const [g, lado] of [
      [ga, 1],
      [gb, -1],
    ] as const) {
      const punta = (r: number): Punto => en(en(centro, g, r, 0), g, 0, lado * MURO_A_M)
      muro(tramo(punta(CANTERO[0]), punta(CANTERO[1]), GROSOR_DEL_MURO_M))
    }
    for (const [r, especie] of HILERAS) {
      const h = gradosDe(MURO_A_M + GROSOR_DEL_MURO_M / 2 + 0.5, r)
      const [g0, g1] = [ga + h, gb - h]
      const n = Math.max(1, Math.round(((g1 - g0) * rad(1) * r) / PASO_DE_MATAS_M))
      for (let i = 0; i <= n; i++) {
        const p = en(centro, g0 + ((g1 - g0) * i) / n, r, 0)
        // Una de cada cinco verdes lleva su flor.
        sitios[especie === 'salvia' && i % 5 === 2 ? 'bugambilia' : especie].push(p)
      }
    }
  }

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
      { especie: 'tronadora', sitios: sitios.tronadora },
      { especie: 'salvia', sitios: sitios.salvia },
      { especie: 'bugambilia', sitios: sitios.bugambilia },
      // Los dos árboles de la franja de pasto, al poniente.
      { especie: 'mezquite', sitios: [en(centro, 145, 22.8, 0), en(centro, 231, 21.4, 0)] },
    ],
    contorno: ovalo(centro, PLAZA_M, PLAZA_M, 0, 16),
  }
}
