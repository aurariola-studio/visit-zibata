/**
 * Residencial Los Robles (data/geographic/conjuntos.json, `tipo: "robles"`), entre Altana y Plaza Xentric Anáhuac.
 * No tiene polígono en OpenStreetMap, pero sí su circuito de calles de un solo sentido: dos largas (la del suroeste y
 * la del noreste), unidas por una corta en cada extremo. La disposición se genera sobre ese circuito, a partir de lo
 * que se ve en la captura satelital del propietario: una hilera de casas por fuera de cada calle larga y, dentro del
 * circuito, dos hileras de espaldas. En el extremo noroeste del bloque central va la casa club con su alberca. Es una
 * disposición plausible, no el plano de lotes. Funciones puras: sin azar.
 *
 * El plano vive en un marco propio: `u` corre a lo largo de la calle suroeste desde el punto de arranque que da
 * `eje`, y `v` entra hacia el noreste, donde está la otra calle larga.
 */

import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { type Conjunto, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'

/** Distancia entre los ejes de las dos calles largas, medida sobre OpenStreetMap (45 a 48 m). */
const V_NORESTE = 46.5
/** Del eje de la calle al frente de la casa: media calzada y el jardín. */
export const RETIRO = 6
const ANCHO_CASA = 6
const FONDO_CASA = 13
/** Las hileras del bloque central arrancan después de la casa club; las de afuera, pasada la calle corta. */
const U_CENTRO = 31
const U_FUERA = 6
const U_FIN = 122
/** Frente de la hilera sureste: la calle corta pasa por u = 126 a 134 y se deja el retiro de siempre. */
const U_SURESTE = 140
/** La calle corta del extremo, recta y paralela a esa hilera (en OpenStreetMap corre sesgada). */
const U_CORTA = U_SURESTE - RETIRO
/** Una casa a menos de esto del eje de una calle de OpenStreetMap se descarta. */
const LIBRE_DE_CALLE = 4
const ALTURA_CASA = 2 * PISO + 0.5
/** Cuatro tipologías (Acacia, Olivo, Roble, Encino), por parejas espejadas. */
const TIPOS = 4

/** Del eje de la entrada al eje de cada carril: cada uno pasa por un vano del portal y la caseta queda en medio. */
const MEDIO_CAMELLON = 3.8

/**
 * Las calles que sustituyen a las de OpenStreetMap: la entrada, ancha porque es de entrada y salida (dos carriles); el
 * circuito, escuadrado al marco del plano para que cada hilera tenga su calle a la misma distancia, y el rabo que
 * sigue de la calle corta. El último tramo del circuito, un rabo hacia la avenida que no llega, no se dibuja.
 */
export function callesDeRobles(
  circuito: readonly Punto[],
  eje: readonly [Punto, Punto],
): Punto[][] {
  const [avenida, cruce] = circuito as [Punto, Punto]
  const dx = cruce[0] - avenida[0]
  const dy = cruce[1] - avenida[1]
  const largo = Math.hypot(dx, dy)
  const carril = (lado: number): Punto[] => {
    const x = (-dy / largo) * lado * MEDIO_CAMELLON
    const y = (dx / largo) * lado * MEDIO_CAMELLON
    return [
      [avenida[0] + x, avenida[1] + y],
      [avenida[0] + dx * 0.75 + x, avenida[1] + dy * 0.75 + y],
      cruce,
    ]
  }
  const { aMundo } = marco(eje)
  const enU = (puntos: readonly Punto[]) => puntos.map(([a, b]) => aMundo(a, b))
  const vuelta = enU([
    [U_CORTA - 4, 0],
    [U_CORTA - 1, 1],
    [U_CORTA, 4],
    [U_CORTA, V_NORESTE - 4],
    [U_CORTA - 1, V_NORESTE - 1],
    [U_CORTA - 4, V_NORESTE],
    [1.5, V_NORESTE],
  ])
  const rabo = enU([
    [U_CORTA, 4],
    [U_CORTA, -21],
  ])
  return [carril(1), carril(-1), [cruce, ...vuelta], rabo]
}

/** El marco del plano: `u` hacia donde corre el eje y `v` a su izquierda (con u al sureste, v al noreste). */
function marco(eje: readonly [Punto, Punto]) {
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const v: Punto = [-u[1], u[0]]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] + b * v[0],
    eje[0][1] + a * u[1] + b * v[1],
  ]
  return { u, v, aMundo }
}

export function disponerRobles(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const { u, v, aMundo } = marco(eje)
  const rect = (u0: number, v0: number, u1: number, v1: number): Punto[] => {
    const anillo = [aMundo(u0, v0), aMundo(u1, v0), aMundo(u1, v1), aMundo(u0, v1)]
    return [...anillo, anillo[0] as Punto]
  }
  const libre = (anillo: readonly Punto[]): boolean =>
    muestras(anillo).every((p) => calles.every((c) => distancia(p, c) >= LIBRE_DE_CALLE))

  const edificios: EdificioConjunto[] = []
  // Cada hilera: de qué lado de su calle, hacia dónde mira y por dónde corre.
  const hileras = [
    { nombre: 'suroeste, afuera', frente: -RETIRO, mira: 1, u0: 50, desfase: 0 },
    { nombre: 'suroeste, adentro', frente: RETIRO, mira: -1, u0: U_CENTRO, desfase: 1 },
    { nombre: 'noreste, adentro', frente: V_NORESTE - RETIRO, mira: 1, u0: U_CENTRO, desfase: 2 },
    { nombre: 'noreste, afuera', frente: V_NORESTE + RETIRO, mira: -1, u0: U_FUERA, desfase: 3 },
  ] as const
  for (const h of hileras) {
    // `mira` es el sentido en v hacia el que da la fachada: la casa crece hacia el lado contrario.
    const crece = -h.mira
    const v0 = h.frente
    const v1 = h.frente + crece * FONDO_CASA
    const n = Math.floor((U_FIN - h.u0) / ANCHO_CASA)
    for (let k = 0; k < n; k++) {
      const a0 = h.u0 + k * ANCHO_CASA
      const anillo = rect(a0, Math.min(v0, v1), a0 + ANCHO_CASA, Math.max(v0, v1))
      if (!libre(anillo)) continue
      // El frente de una casa que mira a -v tiene su +x hacia -u; a +v, hacia +u: el centro del borde delantero
      // es el mismo punto y lo que cambia es el giro.
      edificios.push({
        nombre: `Hilera ${h.nombre}, casa ${k + 1}`,
        anillo,
        altura: ALTURA_CASA,
        tono: 'B',
        modelo: (Math.floor(k / 2) + h.desfase) % TIPOS,
        ala: {
          frente: aMundo(a0 + ANCHO_CASA / 2, v0),
          mira: [v[0] * h.mira, v[1] * h.mira],
          largo: ANCHO_CASA,
          fondo: FONDO_CASA,
          espejo: k % 2 === 1,
        },
      })
    }
  }

  // Hilera sureste, por fuera de la calle corta del extremo (donde el satélite muestra otra tira de casas de cara a
  // ella, junto al monte): once casas de ancho a lo largo de v, con el frente hacia -u.
  for (let k = 0; k < 11; k++) {
    const v0 = -20 + k * ANCHO_CASA
    const anillo = rect(U_SURESTE, v0, U_SURESTE + FONDO_CASA, v0 + ANCHO_CASA)
    if (!libre(anillo)) continue
    edificios.push({
      nombre: `Hilera sureste, casa ${k + 1}`,
      anillo,
      altura: ALTURA_CASA,
      tono: 'B',
      modelo: (Math.floor(k / 2) + 1) % TIPOS,
      ala: {
        frente: aMundo(U_SURESTE, v0 + ANCHO_CASA / 2),
        mira: [-u[0], -u[1]],
        largo: ANCHO_CASA,
        fondo: FONDO_CASA,
        espejo: k % 2 === 1,
      },
    })
  }

  // Casa club en el extremo noroeste del bloque central, con la fachada hacia la calle corta y la alberca delante.
  const CLUB = { u0: 17, u1: 28, v0: 16, v1: 30 }
  edificios.push({
    nombre: 'Casa club',
    anillo: rect(CLUB.u0, CLUB.v0, CLUB.u1, CLUB.v1),
    altura: 2 * PISO + 0.6,
    tono: 'B',
    modelo: TIPOS,
    ala: {
      frente: aMundo(CLUB.u0, (CLUB.v0 + CLUB.v1) / 2),
      mira: [-u[0], -u[1]],
      largo: CLUB.v1 - CLUB.v0,
      fondo: CLUB.u1 - CLUB.u0,
    },
  })
  const suelos: Conjunto['suelos'] = [
    { nombre: 'Terraza de la casa club', anillo: rect(7, 14, 16, 32), superficie: 'concreto' },
    { nombre: 'Alberca de la casa club', anillo: rect(8, 17, 14.5, 29), superficie: 'agua' },
  ]
  // Los suelos de la casa club van dentro del bloque: todo debe quedar lejos de las calles.
  for (const s of suelos)
    if (!libre(s.anillo))
      throw new Error(`robles: "${s.nombre}" queda a menos de ${LIBRE_DE_CALLE} m de una calle`)
  if (!libre(rect(CLUB.u0, CLUB.v0, CLUB.u1, CLUB.v1)))
    throw new Error('robles: la casa club queda a menos de 4 m de una calle')

  // Una fila de árboles de copa chica en el hueco entre las dos hileras de espaldas, como en la captura.
  const vHueco = (RETIRO + FONDO_CASA + (V_NORESTE - RETIRO - FONDO_CASA)) / 2
  const arboles: Punto[] = []
  for (let a = U_CENTRO + 3; a < U_FIN; a += ANCHO_CASA) arboles.push(aMundo(a, vHueco))

  return {
    edificios,
    suelos,
    pergolas: [],
    andadores: [],
    arboles,
    contorno: rect(-3, -22, U_SURESTE + FONDO_CASA + 4, V_NORESTE + RETIRO + FONDO_CASA + 2).slice(
      0,
      -1,
    ),
  }
}
