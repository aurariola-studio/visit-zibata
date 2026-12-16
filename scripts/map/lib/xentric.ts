/**
 * Xentric Anáhuac (data/geographic/conjuntos.json, `tipo: "xentric"`): plaza comercial en U de cinco niveles, con
 * un estacionamiento al centro. La disposición se escribe en un marco (a, b) propio: `a` corre a lo largo del ala
 * larga y `b` entra al terreno, perpendicular. Las medidas salen de las huellas abiertas, que quedan alineadas con
 * ese marco (el ala larga y los dos brazos), de la ubicación de los locales y del plano de rentas de la planta baja
 * que aportó el propietario, girado 180 grados respecto del mapa. Es una disposición plausible, no un levantamiento.
 *
 * Cada bahía de las alas es una instancia del mismo modelo (22 locales en el ala larga del plano). Al oriente la huella
 * abierta sigue con otro bloque, las suites, que se arma con la misma bahía. Los pabellones del estacionamiento van
 * donde las huellas abiertas los ubican. Funciones puras: sin azar.
 *
 * Guardas que fallan el build en vez de dibujar algo encimado: ninguna pieza se monta sobre otra, ninguna pisa una
 * calle que se conserve ni a una vecina, y ningún estacionamiento ni jardinera cae sobre un edificio.
 */

import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import {
  type Conjunto,
  casco,
  distancia,
  type EdificioConjunto,
  muestras,
  pegarALaCalle,
} from './conjuntos.ts'
import { seMontan, seMontanPoligonos } from './zuri.ts'

/** Frente de una bahía, y lo más que se estira o se encoge para que quepa un número entero en el ala. */
const MODULO = 5.2
/** Alto de las alas (cinco niveles) y de los pabellones, en metros. */
const ALTURA_ALA = 5 * PISO
const ALTURA_PABELLON = 2 * PISO
const ALTURA_CASETA = 6.1
/** Lo más que se pueden meter dos piezas una en otra (esquinas que se tocan), en metros. */
const MONTADO_MAXIMO = 0.3
/** Distancia mínima de un edificio al eje de una calle que se conserva, y de un estacionamiento. */
const LIBRE_EDIFICIO = 1.5
/** Un estacionamiento llega a 1,9 m del eje de una calle: la boca de un acceso toca el borde de la calzada (de unos 3,7 m). */
const LIBRE_ESTACIONAMIENTO = 1.9
/** Aire mínimo entre una pieza y un edificio vecino. */
const LIBRE_VECINA = 2
const MARGEN_CONTORNO = 3
interface Ala {
  nombre: string
  /** Línea del frente: de `desde` a `hasta` a lo largo de `dir`, en (a, b). */
  desde: Punto
  hasta: Punto
  mira: Punto
  fondo: number
}

/** Alas de bahías. El ala larga del plano (112 a 133) va con sus dos esquinas; los brazos salen de su cara interior. */
const ALAS: readonly Ala[] = [
  { nombre: 'Ala larga', desde: [-82.7, -12.5], hasta: [60.2, -12.5], mira: [0, 1], fondo: 13 },
  {
    nombre: 'Brazo oriente',
    desde: [46.5, -12.5],
    // Llega hasta la calle del norte (su eje está a unos 81 m).
    hasta: [46.5, 76.5],
    mira: [-1, 0],
    fondo: 13,
  },
  {
    nombre: 'Brazo poniente',
    desde: [-67.8, -12.5],
    hasta: [-67.8, 47],
    mira: [1, 0],
    fondo: 14.9,
  },
  {
    nombre: 'Suites, ala larga',
    desde: [60.2, -12.5],
    hasta: [94.8, -12.5],
    mira: [0, 1],
    fondo: 13,
  },
  { nombre: 'Suites, brazo', desde: [81, -12.5], hasta: [81, 38], mira: [-1, 0], fondo: 13.8 },
]

interface Pabellon {
  nombre: string
  a0: number
  a1: number
  b0: number
  b1: number
  mira: Punto
}

/** Los dos pabellones del centro (2PB y 3PB, 4PB y 5PB) y el de Domino's (6PB), que sigue la columna del brazo poniente. Los tres son de dos pisos. */
const PABELLONES: readonly Pabellon[] = [
  { nombre: 'Pabellón 4PB y 5PB', a0: -35.6, a1: -24.8, b0: 30, b1: 56, mira: [0, -1] },
  { nombre: 'Pabellón 2PB y 3PB', a0: -5.3, a1: 3.4, b0: 30, b1: 56, mira: [0, -1] },
  { nombre: 'Pabellón 6PB (Domino’s)', a0: -82.7, a1: -68.2, b0: 54.2, b1: 67.2, mira: [1, 0] },
]

/** El hueco entre el brazo oriente y las suites no lleva edificio: dos hileras de pérgolas a lo largo de `b`, cada una pegada a su fachada y con el andador al centro, como en las fotos. */
const PERGOLAS: readonly { a0: number; a1: number; b0: number; b1: number }[] = [
  { a0: 61, a1: 66, b0: 6, b1: 46 },
  { a0: 74.5, a1: 79.5, b0: 6, b1: 46 },
]

/**
 * Todo el patio de la U es un solo estacionamiento, de las alas a la calle del norte: el generador (`estacionamiento.ts`) pone los
 * cajones, las medianas y las calles, y esquiva los dos pabellones del centro. Llega a 0,3 m de cada ala. Los dos accesos del norte (posición `a`
 * sobre la calle, estimados desde donde las calles de OpenStreetMap entraban) bajan en una pata de 7,2 m con la boca abierta, y la
 * tercera salida (la del poniente, que marcó el propietario) es una calle sin cajones. Todas las bocas llegan pegadas al borde de la calzada.
 */
const PATIO = { a0: -67.5, a1: 46.2, b0: -12.2, b1: 74.5, calle: 77.7 }
const ACCESOS_A = [-52, -19.4]
/**
 * Salida del poniente, la que marcó el propietario: una calle de 6,6 m entre el fin del brazo poniente (b = 47) y el pabellón de
 * Domino's, a 0,3 m de cada uno, que baja del patio a la avenida por el lado del poniente.
 */
const SALIDA_PONIENTE = { b0: 47.3, b1: 53.9 }
const ANCHO_ACCESO = 7.2
const ENSANCHE = 2.5
/** El ala larga corre a -35,5 grados desde el este: hacia ahí corren las hileras. */
const RUMBO = 144.5

export function disponerXentric(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
  vecinas: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largoEje = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largoEje, (eje[1][1] - eje[0][1]) / largoEje]
  const v: Punto = [-u[1], u[0]]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] + b * v[0],
    eje[0][1] + a * u[1] + b * v[1],
  ]
  const vectorMundo = (m: Punto): Punto => [m[0] * u[0] + m[1] * v[0], m[0] * u[1] + m[1] * v[1]]

  const edificios: EdificioConjunto[] = []
  const rect = (a0: number, b0: number, a1: number, b1: number): Punto[] => {
    const anillo = [aMundo(a0, b0), aMundo(a1, b0), aMundo(a1, b1), aMundo(a0, b1)]
    return [...anillo, anillo[0] as Punto]
  }

  for (const ala of ALAS) {
    const largo = Math.hypot(ala.hasta[0] - ala.desde[0], ala.hasta[1] - ala.desde[1])
    const dir: Punto = [
      (ala.hasta[0] - ala.desde[0]) / largo,
      (ala.hasta[1] - ala.desde[1]) / largo,
    ]
    const n = Math.max(1, Math.round(largo / MODULO))
    const ancho = largo / n
    for (let k = 0; k < n; k++) {
      const punto = (s: number, t: number): Punto =>
        aMundo(
          ala.desde[0] + (k * ancho + s) * dir[0] - t * ala.mira[0],
          ala.desde[1] + (k * ancho + s) * dir[1] - t * ala.mira[1],
        )
      const anillo = [punto(0, 0), punto(ancho, 0), punto(ancho, ala.fondo), punto(0, ala.fondo)]
      anillo.push(anillo[0] as Punto)
      edificios.push({
        nombre: `${ala.nombre}, bahía ${k + 1}`,
        anillo,
        altura: ALTURA_ALA,
        tono: 'B',
        modelo: 0,
        ala: {
          frente: punto(ancho / 2, 0),
          mira: vectorMundo(ala.mira),
          largo: ancho,
          fondo: ala.fondo,
        },
      })
    }
  }

  for (const p of PABELLONES) {
    const horizontal = p.mira[0] !== 0
    const largo = horizontal ? p.b1 - p.b0 : p.a1 - p.a0
    const fondo = horizontal ? p.a1 - p.a0 : p.b1 - p.b0
    // El frente es el lado que da hacia donde mira: el cuerpo crece hacia el lado contrario.
    const frente: Punto = horizontal
      ? [p.mira[0] > 0 ? p.a1 : p.a0, (p.b0 + p.b1) / 2]
      : [(p.a0 + p.a1) / 2, p.mira[1] > 0 ? p.b1 : p.b0]
    edificios.push({
      nombre: p.nombre,
      anillo: rect(p.a0, p.b0, p.a1, p.b1),
      altura: ALTURA_PABELLON,
      tono: 'B',
      modelo: 1,
      ala: { frente: aMundo(frente[0], frente[1]), mira: vectorMundo(p.mira), largo, fondo },
    })
  }

  // Caseta de acceso con su marquesina, del lado de la calle, con el rótulo hacia quien llega.
  // Va sobre la calle de servicio de las suites (a unos 81 m): la marquesina cubre sus dos sentidos.
  const caseta = { a0: 73.1, a1: 88.1, b0: 59.5, b1: 65.5 }
  edificios.push({
    nombre: 'Caseta de acceso',
    anillo: rect(caseta.a0, caseta.b0, caseta.a1, caseta.b1),
    altura: ALTURA_CASETA,
    tono: 'B',
    modelo: 2,
    ala: {
      frente: aMundo((caseta.a0 + caseta.a1) / 2, caseta.b1),
      mira: vectorMundo([0, 1]),
      largo: caseta.a1 - caseta.a0,
      fondo: caseta.b1 - caseta.b0,
    },
  })

  const pergolas = PERGOLAS.map((p, i) => ({
    nombre: `Pérgolas ${i + 1}`,
    anillo: rect(p.a0, p.b0, p.a1, p.b1),
  }))

  // El patio más una pata por acceso hasta la calle del norte y otra hasta la avenida del poniente, cada una con la boca abierta
  // (como un radio de giro) y pegada a la calle: la boca llega a LIBRE_ESTACIONAMIENTO m de su eje, y sigue su trazo.
  const medio = ANCHO_ACCESO / 2
  const llegarNorte = (a: number): number =>
    pegarALaCalle(
      (b) => aMundo(a, b),
      calles,
      LIBRE_ESTACIONAMIENTO + 0.03,
      PATIO.b1,
      PATIO.calle + 12,
    )
  const bocaNorte = (a: number): Punto[] => {
    const xs = [a + medio + ENSANCHE, a + medio, a, a - medio, a - medio - ENSANCHE]
    const tope = xs.map((x) => (calles.length === 0 ? PATIO.calle : llegarNorte(x)))
    return [
      [a + medio, PATIO.b1],
      [a + medio, (tope[1] as number) - ENSANCHE],
      ...xs.map((x, i): Punto => [x, tope[i] as number]),
      [a - medio, (tope[3] as number) - ENSANCHE],
      [a - medio, PATIO.b1],
    ]
  }
  const llegarPoniente = (b: number): number =>
    calles.length === 0
      ? -97
      : pegarALaCalle(
          (x) => aMundo(x, b),
          calles,
          LIBRE_ESTACIONAMIENTO + 0.03,
          PATIO.a0,
          PATIO.a0 - 45,
        )
  const salida = SALIDA_PONIENTE
  const bocaPoniente: Punto[] = [
    [PATIO.a0, salida.b1],
    [llegarPoniente(salida.b1) + ENSANCHE, salida.b1],
    [llegarPoniente(salida.b1 + ENSANCHE), salida.b1 + ENSANCHE],
    [llegarPoniente((salida.b0 + salida.b1) / 2), (salida.b0 + salida.b1) / 2],
    [llegarPoniente(salida.b0 - ENSANCHE), salida.b0 - ENSANCHE],
    [llegarPoniente(salida.b0) + ENSANCHE, salida.b0],
    [PATIO.a0, salida.b0],
  ]
  const puntos: Punto[] = [
    [PATIO.a0, PATIO.b0],
    [PATIO.a1, PATIO.b0],
    [PATIO.a1, PATIO.b1],
  ]
  for (const a of [...ACCESOS_A].sort((x, y) => y - x)) puntos.push(...bocaNorte(a))
  puntos.push([PATIO.a0, PATIO.b1], ...bocaPoniente)
  const suelos: Conjunto['suelos'] = [
    {
      nombre: 'Estacionamiento del patio',
      anillo: [...puntos, puntos[0] as Punto].map(([a, b]) => aMundo(a, b)),
      superficie: 'estacionamiento',
      rumbo: RUMBO,
      // Los pabellones del centro son obstáculos para los cajones.
      huecos: [
        ...PABELLONES.filter((p) => p.a0 > PATIO.a0 && p.a1 < PATIO.a1 && p.b1 < PATIO.b1).map(
          (p) => rect(p.a0, p.b0, p.a1, p.b1),
        ),
        // La salida del poniente es una calle: sin cajones, de la boca al patio.
        rect(PATIO.a0 - 60, salida.b0, PATIO.a0 + 0.6, salida.b1),
      ],
      accesos: ACCESOS_A.map((a) => aMundo(a, PATIO.calle)),
    },
  ]

  // El andador entre las dos hileras de pérgolas va pavimentado.
  const [p0, p1] = PERGOLAS as readonly [(typeof PERGOLAS)[number], (typeof PERGOLAS)[number]]
  suelos.push({
    nombre: 'Andador de las pérgolas',
    anillo: rect(p0.a1 + 0.2, p0.b0, p1.a0 - 0.2, p0.b1),
    superficie: 'concreto',
  })

  // Guardas.
  const cuatro = (anillo: readonly Punto[]): Punto[] => anillo.slice(0, 4)
  for (const [i, a] of edificios.entries())
    for (const b of edificios.slice(i + 1))
      if (seMontan(cuatro(a.anillo), cuatro(b.anillo), -MONTADO_MAXIMO))
        throw new Error(`xentric: "${a.nombre}" y "${b.nombre}" se montan`)
  // Un pabellón dentro del estacionamiento es un hueco suyo, no un choque.
  const esHueco = (s: (typeof suelos)[number], e: EdificioConjunto): boolean =>
    e.modelo === 1 && (s.huecos ?? []).some((h) => seMontanPoligonos(h, e.anillo))
  for (const s of suelos)
    for (const e of edificios)
      if (!esHueco(s, e) && seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`xentric: "${s.nombre}" se monta sobre "${e.nombre}"`)
  for (const p of pergolas) {
    for (const e of edificios)
      if (seMontan(cuatro(p.anillo), cuatro(e.anillo), 0))
        throw new Error(`xentric: "${p.nombre}" se monta sobre "${e.nombre}"`)
    for (const s of suelos)
      if (seMontanPoligonos(p.anillo, s.anillo))
        throw new Error(`xentric: "${p.nombre}" se monta sobre "${s.nombre}"`)
  }
  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  for (const e of edificios) {
    // La caseta está sobre una calle a propósito.
    if (e.modelo === 2) continue
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(`xentric: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
    if (calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], e.anillo))))
      throw new Error(`xentric: una calle cruza "${e.nombre}"`)
  }
  for (const p of pergolas)
    if (muestras(p.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(`xentric: "${p.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO)
    )
      throw new Error(
        `xentric: "${s.nombre}" queda a menos de ${LIBRE_ESTACIONAMIENTO} m de una calle`,
      )
  // Una calle que se conserva no puede entrar en un estacionamiento (el borde solo mide la cercanía).
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      calles.some((c) => c.some((q) => puntoEnPoligono(q[0], q[1], s.anillo)))
    )
      throw new Error(`xentric: una calle entra en "${s.nombre}"`)
  for (const pieza of [...edificios.map((e) => e.anillo), ...suelos.map((s) => s.anillo)])
    for (const z of vecinas)
      if (
        muestras(pieza).some(
          (q) => distancia(q, z) < LIBRE_VECINA || puntoEnPoligono(q[0], q[1], z),
        )
      )
        throw new Error('xentric: una pieza queda a menos de 2 m de un edificio vecino')

  const esquinas = [...edificios, ...suelos, ...pergolas].flatMap((p) => p.anillo.slice(0, -1))
  return {
    edificios,
    suelos,
    pergolas,
    andadores: [],
    arboles: [],
    contorno: casco(esquinas, MARGEN_CONTORNO),
  }
}
