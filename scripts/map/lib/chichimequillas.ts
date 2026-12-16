/**
 * La entrada de Chichimequillas: seis torres cilíndricas de piedra braza en una sola línea que cruza el Paseo de las
 * Pitahayas, vistas desde dentro de Zibatá hacia afuera y de sur a norte: la 1 (chica), el paso peatonal, la 2 (alta),
 * la entrada A con su pluma, la 3 (alta), la entrada B con su pluma, la 4 (alta, más metida), la salida A con su pluma,
 * la 5 (alta), la salida B con su pluma, el paso peatonal y la 6 (chica). El techo de acero y tablillas va de la 3 a la
 * 5 y toca a la 4 por un lado.
 *
 * Cada torre alta queda entre dos carriles (3,6 m cada uno, torres de 3,8 m) y los pasos peatonales
 * van junto a la primera y la última, así que el conjunto mide unos 42 m y lo ordenan tres medidas que coinciden: las
 * calzadas de OpenStreetMap son la entrada A (t = 18,7) y la salida A (t = 34,2), las banquetas, propias en los 64 m de
 * la caseta (el mapa no genera ninguna ahí) y a 6 m de cada calzada como las de fuera, y las huellas abiertas de Google Open Buildings (ocultas en
 * `ajustes-edificios.json`) caen en las torres 1, 3 y 5 con 0,5 m de error en las dos primeras y 1,6 en la 5. El resto,
 * de la descripción y las fotos del propietario, a ojo. Las alturas (14 y 7,5 m) se midieron contra un auto. Todo son
 * piezas levantadas que viajan en las teselas. Sin letrero.
 *
 * Marco local: `s` corre a lo largo del eje (de oeste a este, hacia dentro de Zibatá) y `t` sale a su izquierda, hacia
 * el norte: la línea de torres corre casi a lo largo de `t`.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { type Caja, marcoLocal, pluma } from './entrada.ts'

export interface Torre {
  s: number
  t: number
  radio: number
  alto: number
  /** Puerta de caseta en la cara que mira hacia dentro de Zibatá. */
  puerta?: boolean
}

/** El eje de la línea de torres: inclinada un poco respecto a `t`, como las huellas abiertas. */
export const sDeLinea = (t: number): number => -0.1 - 0.1431 * (t - 9.46)

const ALTA = { radio: 1.9, alto: 14 }
const CHICA = { radio: 1.55, alto: 7.5 }
const ANCHO_CARRIL = 3.6

/** Las dos calzadas de OpenStreetMap del Paseo: la que entra (A de entrada) y la que sale (A de salida). */
export const VIAS = { entra: 894799793, sale: 711494961 }
/** Su `t` en la caseta. */
export const ENTRADA_A = 18.7
export const SALIDA_A = 34.2
/** Cada carril B va al otro lado de una torre: carril, torre y carril sin hueco. */
const PASO = ANCHO_CARRIL / 2 + ALTA.radio
export const ENTRADA_B = ENTRADA_A + 2 * PASO
export const SALIDA_B = SALIDA_A + 2 * PASO

/** Fondo del techo, de la línea de torres hacia fuera (m): la torre 4 queda pegada a su borde de afuera. */
const FONDO = 6

/** Ancho de la banqueta, lo que la separa de una torre (con su zócalo de 0,28 m) o de un carril, y la banqueta de cada lado. */
const ACERA = 2.8
const HUECO = 0.8
const ZOCALO = 0.28
const ACERA_SUR = ENTRADA_A - PASO - ALTA.radio - ZOCALO - HUECO - ACERA / 2
const ACERA_NORTE = SALIDA_B + ANCHO_CARRIL / 2 + HUECO + ACERA / 2
/** Las torres chicas quedan al otro lado de la banqueta, con el mismo hueco que las altas. */
const T1_T = ACERA_SUR - ACERA / 2 - HUECO - ZOCALO - CHICA.radio
const T6_T = ACERA_NORTE + ACERA / 2 + HUECO + ZOCALO + CHICA.radio

/** De sur a norte, como en la foto: la 1 y la 6 son chicas; la 3, la 4 y la 5 caen entre carriles. */
export const TORRES: readonly Torre[] = [
  { s: sDeLinea(T1_T), t: T1_T, ...CHICA, puerta: true },
  { s: sDeLinea(ENTRADA_A - PASO), t: ENTRADA_A - PASO, ...ALTA, puerta: true },
  { s: sDeLinea(ENTRADA_A + PASO), t: ENTRADA_A + PASO, ...ALTA },
  // La más metida: su cara de adentro toca el borde de afuera del techo, que no la atraviesa.
  {
    s: sDeLinea((ENTRADA_B + SALIDA_A) / 2) - FONDO - ALTA.radio + 0.25,
    t: (ENTRADA_B + SALIDA_A) / 2,
    ...ALTA,
  },
  { s: sDeLinea(SALIDA_A + PASO), t: SALIDA_A + PASO, ...ALTA },
  { s: sDeLinea(T6_T), t: T6_T, ...CHICA, puerta: true },
]

/** El techo, de la torre 3 a la 5 (toca a cada una por su cara de adentro), y su altura libre. */
const [TORRE_3, TORRE_5] = [TORRES[2] as Torre, TORRES[4] as Torre]
export const TECHO = {
  t: [TORRE_3.t + 1.4, TORRE_5.t - 1.4] as [number, number],
  fondo: FONDO,
  base: 4.45,
}

/** Dónde cae cada pluma: en `s` y entre las guarniciones del carril. */
const PLUMAS: { t: [number, number]; s: number }[] = [ENTRADA_A, ENTRADA_B, SALIDA_A, SALIDA_B].map(
  (t) => ({ t: [t - ANCHO_CARRIL / 2, t + ANCHO_CARRIL / 2], s: sDeLinea(t) + 1.6 }),
)

/** La mitad de la caseta en `s`: todo lo que va por pares (carriles B, banquetas, retornos) es simétrico alrededor. */
const S0 = -2
/** Donde los carriles B se abren de la calzada y donde vuelven a ella, y la parte donde van a su `t` entera. */
const TRAMO: [number, number] = [S0 - 32, S0 + 32]
const PLENO: [number, number] = [-6, 2]
/** Los retornos, uno a cada lado y en espejo: a qué distancia de `S0`. */
const RETORNO = 44
/** Cuánto se extiende la banqueta propia a cada lado de `S0` (ahí el mapa no genera ninguna) y hasta dónde va a su sitio entero. */
const BANQUETA = 52
const BANQUETA_PLENA = 8
/** La vía de OpenStreetMap cuya clase (servicio, sin banquetas) toman los retornos: así el mapa no les dibuja cruces. */
const ENLACE = 894799792

/** De 0 a 1 con arranque y llegada suaves. */
export const suave = (x: number): number => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}

/** Cuánto se separa un carril B de su calzada en `s`: 0 sobre ella, 1 en la caseta. */
const separacion = (s: number): number =>
  Math.min(
    suave((s - TRAMO[0]) / (PLENO[0] - TRAMO[0])),
    suave((TRAMO[1] - s) / (TRAMO[1] - PLENO[1])),
  )

/** El `t` de una poligonal (s, t) en la `s` dada, interpolado. */
export function tEn(linea: readonly Punto[], s: number, extrapola = false): number {
  for (let i = 0; i < linea.length - 1; i++) {
    const [a, b] = [linea[i] as Punto, linea[i + 1] as Punto]
    if ((a[0] - s) * (b[0] - s) <= 0 && a[0] !== b[0])
      return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0])
  }
  if (extrapola && linea.length > 1) {
    const [a, b] = s < (linea[0] as Punto)[0] ? [linea[0], linea[1]] : [linea.at(-2), linea.at(-1)]
    const [p, q] = [a as Punto, b as Punto]
    return p[1] + ((q[1] - p[1]) * (s - p[0])) / (q[0] - p[0])
  }
  throw new Error(`chichimequillas: la calzada no cruza s = ${s}`)
}

/**
 * Un carril B que se abre de la calzada de OpenStreetMap, va a `t` en la caseta y vuelve a ella, en (s, t). `sentido`
 * es el de la vía (1 si sus `s` crecen) y deja la poligonal en ese orden, que la banqueta usa.
 */
export function carril(calzada: readonly Punto[], t: number, sentido: 1 | -1): Punto[] {
  const n = Math.ceil((TRAMO[1] - TRAMO[0]) / 2)
  const puntos = Array.from({ length: n + 1 }, (_, k): Punto => {
    const s = TRAMO[0] + ((TRAMO[1] - TRAMO[0]) * k) / n
    const base = tEn(calzada, s)
    return [s, base + (t - base) * separacion(s)]
  })
  return sentido === 1 ? puntos : puntos.reverse()
}

/** Un retorno entre las dos calzadas en `s`: un tramo recto y perpendicular, que une la de salida con la de entrada. */
export function retorno(entrada: readonly Punto[], salida: readonly Punto[], s: number): Punto[] {
  return [
    [s, tEn(salida, s)],
    [s, tEn(entrada, s)],
  ]
}
const LADOS = 12
const SECTORES = 9

/** Un anillo regular de `LADOS` lados, cerrado, en el marco (s, t). */
function circulo(s: number, t: number, radio: number): [number, number][] {
  const anillo: [number, number][] = Array.from({ length: LADOS }, (_, k) => {
    const a = (k / LADOS) * Math.PI * 2 + 0.2
    return [s + Math.cos(a) * radio, t + Math.sin(a) * radio]
  })
  return [...anillo, anillo[0] as [number, number]]
}

/** Ruido repetible en [0, 1): la misma piedra sale igual en cada build. */
function ruido(a: number, b: number, c: number): number {
  let h =
    (Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 13, 1274126177)) >>>
    0
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export type Anillo = {
  anillo: [number, number][]
  tipo: Caja['tipo']
  base: number
  height: number
}

const TONOS = ['roca', 'rocaosc', 'rocaclara', 'rocaocre', 'rocagris'] as const

/**
 * Una piedra: un tramo de arco con un poco de relieve, en una hilada. Las juntas son el núcleo oscuro que se ve entre
 * una y otra.
 */
function piedra(
  torre: Torre,
  indice: number,
  hilada: number,
  sector: number,
  base: number,
  fin: number,
): Anillo {
  const { s, t, radio } = torre
  const paso = (Math.PI * 2) / SECTORES
  const a0 = hilada * 0.55 + indice + sector * paso + 0.03
  const a1 = a0 + paso - 0.07
  const af = (a0 + a1) / 2
  const sale = ruido(indice, hilada, sector) * 0.12
  const p = (a: number, r: number): [number, number] => [s + Math.cos(a) * r, t + Math.sin(a) * r]
  const anillo = [
    p(a0, radio + sale),
    p(af, radio + sale + 0.04),
    p(a1, radio + sale),
    p(a1, radio - 0.2),
    p(a0, radio - 0.2),
  ]
  const tono = TONOS[
    Math.floor(ruido(sector, hilada, indice + 50) * TONOS.length)
  ] as (typeof TONOS)[number]
  return { anillo: [...anillo, anillo[0] as [number, number]], tipo: tono, base, height: fin }
}

/** Las piezas de una torre: núcleo, zócalo, hiladas de piedra braza, bandas oscuras y remate con vuelo. */
export function piezasDeTorre(torre: Torre, indice: number): Anillo[] {
  const { s, t, radio, alto } = torre
  const piezas: Anillo[] = [
    { anillo: circulo(s, t, radio - 0.1), tipo: 'rocaclara', base: 0, height: alto - 0.5 },
    { anillo: circulo(s, t, radio + 0.28), tipo: 'rocagris', base: 0, height: 0.55 },
  ]
  for (let y = 0.55, k = 0; y < alto - 0.55; k++) {
    const fin = Math.min(y + 0.7 + ruido(indice, k, 3) * 0.45, alto - 0.55)
    for (let sector = 0; sector < SECTORES; sector++)
      piezas.push(piedra(torre, indice, k, sector, y, fin))
    y = fin
  }
  // Dos bandas oscuras a un 60 y un 84 % (una sola en las chicas), salidas de la piedra.
  for (const f of torre.alto > 10 ? [0.6, 0.84] : [0.62])
    piezas.push({
      anillo: circulo(s, t, radio + 0.2),
      tipo: 'farol',
      base: alto * f,
      height: alto * f + 0.5,
    })
  piezas.push({
    anillo: circulo(s, t, radio + 0.3),
    tipo: 'rocaosc',
    base: alto - 0.55,
    height: alto,
  })
  return piezas
}

/** Un rectángulo (s, t) como anillo, para las piezas rectas. */
export const caja = (s: [number, number], t: [number, number]): [number, number][] => [
  [s[0], t[0]],
  [s[1], t[0]],
  [s[1], t[1]],
  [s[0], t[1]],
  [s[0], t[0]],
]

/** Postes blancos de una pluma y la pluma bajada a rayas, en `s`, de `ta` a `tb`. */
export const puesto = (s: number, ta: number, tb: number): Caja[] => [
  { tipo: 'crema', s: [s - 0.15, s + 0.35], t: [ta - 0.5, ta - 0.05], base: 0, height: 1.25 },
  { tipo: 'crema', s: [s - 0.15, s + 0.35], t: [tb + 0.05, tb + 0.5], base: 0, height: 1.25 },
  ...pluma(s, ta, tb),
]

/** La isleta de bugambilias sigue a la torre 1 cuando ésta se corre (estaba pensada para t = 9,15). */
const DT = T1_T - 9.15

/** Las piezas rectas del acceso: plumas con sus postes y la isleta de bugambilias al sur, junto a la torre 1. */
export const CAJAS_DE_CHICHIMEQUILLAS: readonly Caja[] = [
  // La isleta entre la calle de servicio y la torre 1, con su guarnición, donde va la bugambilia.
  { tipo: 'concreto', s: [-12.3, -1.8], t: [6.55 + DT, 6.9 + DT], base: 0, height: 0.16 },
  { tipo: 'concreto', s: [-12.3, -11.95], t: [2.9 + DT, 6.9 + DT], base: 0, height: 0.16 },
  { tipo: 'concreto', s: [-1.8, -1.45], t: [2.9 + DT, 6.9 + DT], base: 0, height: 0.16 },
  { tipo: 'concreto', s: [-12.3, -1.45], t: [2.55 + DT, 2.9 + DT], base: 0, height: 0.16 },
  // Una pluma por carril de autos: a rayas blancas y rojas, bajada, con sus dos postes.
  ...PLUMAS.flatMap(({ t: [a, b], s }) => puesto(s, a + 0.1, b - 0.1)),
]
/**
 * `via` da la geometría de una vía de OpenStreetMap por su id, en metros locales (sin ella no se abre ninguna calzada,
 * que es lo que usan las pruebas).
 */
export function disponerChichimequillas(
  eje: readonly Punto[],
  via: (id: number) => Punto[] = () => [],
): Conjunto {
  const { aMundo, aMarco, rect } = marcoLocal(eje)
  // La entrada A y la salida A son las calzadas de OpenStreetMap tal cual; cada B es un carril que se abre de la suya
  // 32 m antes de la caseta y vuelve a juntarse 32 m después, para que la curva sea suave.
  const entrada = via(VIAS.entra).map(aMarco)
  const salida = via(VIAS.sale).map(aMarco)
  const hayCalzadas = entrada.length > 1 && salida.length > 1
  const mundoDe = (l: Punto[]): Punto[] => l.map(([s, t]) => aMundo(s, t))
  const carriles: NonNullable<Conjunto['carriles']> = hayCalzadas
    ? [
        { via: VIAS.entra, nuevas: [mundoDe(carril(entrada, ENTRADA_B, 1))] },
        { via: VIAS.sale, nuevas: [mundoDe(carril(salida, SALIDA_B, -1))] },
        // Los retornos, a la misma distancia de la mitad de la caseta y en espejo.
        {
          via: ENLACE,
          nuevas: [
            mundoDe(retorno(entrada, salida, S0 - RETORNO)),
            mundoDe(retorno(entrada, salida, S0 + RETORNO)),
          ],
        },
      ]
    : []
  // La torre 4 queda en medio de los dos carriles que la flanquean ahí donde está (más metida que las demás), no donde
  // están las plumas, que es donde se alejan más.
  const torres = TORRES.map((x, i): Torre => {
    if (i !== 3 || !hayCalzadas) return x
    let t = x.t
    for (let k = 0; k < 4; k++) {
      const s = sDeLinea(t) - FONDO - ALTA.radio + 0.25
      const base = tEn(entrada, s, true)
      const b = base + (ENTRADA_B - base) * separacion(s)
      t = (b + tEn(salida, s, true)) / 2
    }
    return { ...x, t, s: sDeLinea(t) - FONDO - ALTA.radio + 0.25 }
  })
  // Las banquetas que cruzan la caseta salen de las que genera el mapa (a 6 m de cada calzada) y van, con una curva
  // larga y suave, a su sitio entre las torres y los carriles, donde se quedan rectas.
  const tEntrada = (s: number): number => (entrada.length > 1 ? tEn(entrada, s, true) : ENTRADA_A)
  const tSalida = (s: number): number => (salida.length > 1 ? tEn(salida, s, true) : SALIDA_A)
  const pasos = Array.from({ length: BANQUETA + 1 }, (_, k) => S0 - BANQUETA + k * 2)
  const llegada = (s: number): number =>
    suave((BANQUETA - Math.abs(s - S0)) / (BANQUETA - BANQUETA_PLENA))
  const banquetas: { nombre: string; linea: Punto[] }[] = [
    {
      nombre: 'Banqueta del sur',
      linea: pasos.map((s): Punto => {
        const w = llegada(s)
        return [s, (tEntrada(s) - 6) * (1 - w) + ACERA_SUR * w]
      }),
    },
    {
      nombre: 'Banqueta del norte',
      linea: pasos.map((s): Punto => {
        const w = llegada(s)
        return [s, (tSalida(s) + 6) * (1 - w) + ACERA_NORTE * w]
      }),
    },
  ]
  const mundo = (anillo: [number, number][]): Punto[] => anillo.map(([s, t]) => aMundo(s, t))
  // El techo sigue la línea de torres: un cuadrilátero de la 3 a la 5, con tablillas por debajo y viga de borde.
  const [t0, t1] = TECHO.t
  const techo = (de: number, hasta: number): [number, number][] => [
    [sDeLinea(t0) + hasta, t0],
    [sDeLinea(t1) + hasta, t1],
    [sDeLinea(t1) - de, t1],
    [sDeLinea(t0) - de, t0],
    [sDeLinea(t0) + hasta, t0],
  ]
  const piezas: Anillo[] = [
    ...torres.flatMap(piezasDeTorre),
    ...CAJAS_DE_CHICHIMEQUILLAS.map((c) => ({
      anillo: caja(c.s, c.t),
      tipo: c.tipo,
      base: c.base,
      height: c.height,
    })),
    {
      anillo: techo(TECHO.fondo, 0.6),
      tipo: 'tabaco',
      base: TECHO.base + 0.3,
      height: TECHO.base + 0.75,
    },
    {
      anillo: techo(TECHO.fondo - 0.3, 0.3),
      tipo: 'miel',
      base: TECHO.base,
      height: TECHO.base + 0.3,
    },
    {
      anillo: techo(TECHO.fondo + 0.15, 0.75),
      tipo: 'tabaco',
      base: TECHO.base + 0.75,
      height: TECHO.base + 1,
    },
    // Las puertas de caseta, al pie de las torres 1, 2 y 6, del lado que mira hacia dentro de Zibatá.
    ...torres
      .filter((x) => x.puerta)
      .map((x) => ({
        anillo: caja([x.s + x.radio - 0.1, x.s + x.radio + 0.2], [x.t - 0.6, x.t + 0.6]),
        tipo: 'farol' as const,
        base: 0.2,
        height: 2.2,
      })),
  ]
  return {
    edificios: [],
    suelos: [],
    pergolas: [],
    andadores: banquetas.map(({ nombre, linea }) => ({
      nombre,
      linea: mundoDe(linea),
      entero: true,
    })),
    // Donde van las banquetas propias el mapa no genera las suyas: se encimarían como líneas apiladas.
    estorbos: [rect([S0 - BANQUETA, S0 + BANQUETA], [0, 56])],
    carriles,
    arboles: [],
    elevadas: piezas.map((p) => ({
      anillo: mundo(p.anillo),
      tipo: p.tipo,
      base: p.base,
      height: p.height,
    })),
    // Ninguna pasada siembra encima de una torre, el techo, los carriles ni la isleta.
    despejado: [
      ...torres.map((x) => rect([x.s - x.radio, x.s + x.radio], [x.t - x.radio, x.t + x.radio], 3)),
      rect([-12, 3], [t0 - 1, t1 + 1], 1),
      rect([-12.3, -1.45], [2.9 + DT, 6.9 + DT], 0.5),
    ],
    plantas: [
      {
        especie: 'bugambilia',
        sitios: [
          [-11, 4.2],
          [-9.6, 5.8],
          [-8.4, 4.4],
          [-7.2, 6.2],
          [-6, 4.5],
          [-4.8, 6.0],
          [-3.6, 4.6],
          [-9, 6.2],
          [-5.4, 6.3],
          [-10.2, 3.6],
          [-2.8, 6.1],
        ].map(([s, t]) => aMundo(s as number, (t as number) + DT)),
      },
      {
        especie: 'biznaga',
        sitios: [
          [-8, -4.2],
          [-6.2, -6],
          [-3.8, -4.6],
          [6.5, -5.2],
          [9.4, -4.4],
          [11.5, -7.5],
          [-5, -8.4],
          [4, 51],
          [7, 50.5],
          [-1, 54],
          [2, 55],
        ].map(([s, t]) => aMundo(s as number, t as number)),
      },
    ],
    contorno: rect([-14, 19], [-14, 58]),
  }
}
