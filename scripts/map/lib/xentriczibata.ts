/**
 * Xentric Zibatá (data/geographic/conjuntos.json, `tipo: "xentriczibata"`): toda la plaza es un solo edificio en U, abierto a
 * Circuito Tuna. El cuerpo central es un ala comercial de dos niveles al frente con las suites de cinco niveles justo detrás
 * (sus balcones dan a la espalda, no a la plaza). De sus dos extremos salen dos brazos delanteros iguales (mismo ancho y mismo
 * largo) que van casi desde la calle hasta el fondo de la plaza, de dos niveles al frente y de cinco desde donde empiezan las
 * suites. Detrás de las suites, otros dos brazos iguales (las alas traseras) arrancan en su espalda, llegan al mismo fondo y
 * miran al patio de recreación, entre ellos (pérgolas al noroeste, alberca al sureste). Entre los brazos delanteros queda el
 * estacionamiento, tras una banqueta. La disposición se escribe en un marco (a, b): `a` corre a lo largo del frente (de
 * noroeste a sureste) y `b` entra al terreno desde la calle. Las medidas salen de la ubicación de los locales y de las fotos y
 * la captura del propietario, que solo dicen qué es cada pieza. Es una disposición plausible, no un levantamiento.
 *
 * Guardas que fallan el build en vez de dibujar algo encimado: ninguna pieza se monta sobre otra, ninguna pisa una
 * calle que se conserve ni a un edificio vecino, y ningún estacionamiento queda a menos de 1,9 m del eje de una calle.
 * Funciones puras: sin azar.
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

const ALTURA_ALA = 2 * PISO + 0.7
const ALTURA_SUITES = 5 * PISO
const ALTURA_TORRE = 3.5 * PISO
const MONTADO_MAXIMO = 0.3
const LIBRE_EDIFICIO = 1.5
/** La boca de un acceso llega al borde de la calzada (la calle dibujada mide unos 3,7 m de ancho). */
const LIBRE_ESTACIONAMIENTO = 1.9
const LIBRE_VECINA = 2
const MARGEN_CONTORNO = 3
/** El frente corre a 132,66 grados desde el este (el eje, a -47,34, visto al revés): hacia ahí corren las hileras. */
const RUMBO = 132.66
/** Frente del ala comercial (b) y fondo de sus bahías; las suites empiezan tras ella. */
const FRENTE_ALA = 6
const FONDO_ALA = 13.5
const FONDO_SUITES = 12.8
/** El cuerpo central corre de DESDE a HASTA sobre `a`; de sus extremos salen los dos brazos. */
const DESDE = -28
const HASTA = 63.2
/** Espalda de las suites (b): ahí empiezan los brazos traseros. */
const ESPALDA = FRENTE_ALA + FONDO_ALA + 0.2 + FONDO_SUITES
/** Fondo de la plaza (b): hasta ahí llegan los cuatro brazos. */
const FONDO_PLAZA = ESPALDA + 15
/** Los cuatro brazos tienen el mismo ancho. Los delanteros salen casi de la calle y llegan al fondo de la plaza. */
const ANCHO_BRAZO = 14
const BRAZOS_DELANTEROS = [
  { nombre: 'Brazo del noroeste', a0: DESDE - ANCHO_BRAZO, a1: DESDE, haciaMas: true },
  { nombre: 'Brazo del sureste', a0: HASTA, a1: HASTA + ANCHO_BRAZO, haciaMas: false },
] as const
/** Cada brazo delantero: dos niveles al frente y, desde donde empiezan las suites, cinco niveles hasta el fondo. */
const SECCIONES_BRAZO = [
  { b0: -22, b1: FRENTE_ALA + FONDO_ALA + 0.2, tramos: 5, modelo: 1, altura: ALTURA_ALA },
  {
    b0: FRENTE_ALA + FONDO_ALA + 0.2,
    b1: FONDO_PLAZA,
    tramos: 4,
    modelo: 3,
    altura: ALTURA_SUITES,
  },
] as const
/** Brazos traseros, dentro del largo de las suites: salen de su espalda, del mismo largo, y miran al patio. */
const BRAZOS_TRASEROS = [
  { nombre: 'Brazo trasero del noroeste', a0: DESDE, a1: DESDE + ANCHO_BRAZO, haciaMas: true },
  { nombre: 'Brazo trasero del sureste', a0: HASTA - ANCHO_BRAZO, a1: HASTA, haciaMas: false },
] as const
/** Torres: la del noroeste junto al brazo y la del rótulo, en la entrada. */
const TORRES = [
  { nombre: 'Torre de Anytime', a0: -27.4, a1: -25.4, b0: -6, b1: -4.8 },
  { nombre: 'Torre del rótulo', a0: 15.2, a1: 17.2, b0: -3, b1: -1.8 },
] as const
/** Banqueta peatonal pegada al borde de Circuito Tuna: su borde exterior sigue la calle y mide `ancho` m donde la calle está más cerca del ala. */
const BANQUETA = { nombre: 'Banqueta de la calle', a0: -19.7, a1: 55.4, ancho: 3.8 }
/** Aire entre la banqueta y el estacionamiento (el bordillo). */
const AIRE_BANQUETA = 0.3
/** `b` del eje de Circuito Tuna frente al centro, cuando no se pasan calles (en las pruebas). */
const CALLE_SIN_DATOS = -43.5
/**
 * Todo el frente es un solo estacionamiento, de la banqueta al ala: el generador (`estacionamiento.ts`) pone los
 * cajones, las medianas y las calles de entrada y salida. Los accesos (posición `a` sobre la calle) son estimados.
 */
const CAMPO = {
  nombre: 'Estacionamiento del frente',
  a0: DESDE + 0.3,
  a1: HASTA - 0.3,
  b1: 4.3,
}
/**
 * Delante de cada brazo el estacionamiento sigue hasta la calle (la franja pavimentada por donde entran los accesos
 * de los extremos, que el propietario marcó): de la punta del brazo al borde de la calle, y hasta la banqueta del centro.
 */
const COLA = {
  b1: SECCIONES_BRAZO[0].b0 - 0.3,
  aNoroeste: -20,
  aSureste: 55.7,
  /** Borde junto a la calle (b) en la punta lejana y en el empalme con el centro: sigue el eje de Circuito Tuna a 1,95 m. */
  noroeste: [-46.7, -44.5],
  sureste: [-41.5, -43],
}
/** `b` del borde de una cola en la posición `a` (recta entre sus dos extremos). */
const bDeCola = (a: number, a0: number, a1: number, [b0, b1]: readonly number[]): number =>
  (b0 as number) + (((b1 as number) - (b0 as number)) * (a - a0)) / (a1 - a0)
/**
 * Los tres accesos que marcó el propietario sobre la captura (posición `a` sobre la calle). El del centro baja desde el
 * frente hasta la calzada de Circuito Tuna (`b` donde termina su boca, a 2 m del eje de la calle); los de los extremos
 * son la propia orilla del estacionamiento, que ya llega a la calle.
 */
const ACCESOS = [
  {
    a: -32.4,
    b: bDeCola(-32.4, BRAZOS_DELANTEROS[0].a0, COLA.aNoroeste, COLA.noroeste),
    pata: false,
  },
  { a: 25.2, b: Number.NaN, pata: true },
  { a: 73.3, b: bDeCola(73.3, COLA.aSureste, BRAZOS_DELANTEROS[1].a1, COLA.sureste), pata: false },
]
const ANCHO_ACCESO = 7.2
const ENSANCHE = 2.5
/** La banqueta se parte donde cruza un acceso, a 0,3 m de su boca abierta (la que se ensancha a cada lado). */
const BANQUETAS = (() => {
  const tramos: [number, number][] = []
  let desde = BANQUETA.a0
  for (const { a } of ACCESOS.filter((x) => x.pata)) {
    tramos.push([desde, a - ANCHO_ACCESO / 2 - ENSANCHE - 0.3])
    desde = a + ANCHO_ACCESO / 2 + ENSANCHE + 0.3
  }
  tramos.push([desde, BANQUETA.a1])
  return tramos
})()
/** El patio de recreación, detrás de las suites. */
const PATIO = {
  a0: DESDE + ANCHO_BRAZO + 0.2,
  a1: HASTA - ANCHO_BRAZO - 0.2,
  b0: ESPALDA + 0.4,
  b1: ESPALDA + 8,
}
const ALBERCA = { a0: 36, a1: 47.5, b0: 34.2, b1: 39.2 }
/** Pérgolas del patio, del lado del noroeste. */
const PERGOLAS = [
  { nombre: 'Pérgola del patio, poniente', a0: -13.5, a1: -5.5, b0: 34.6, b1: 38.8 },
  { nombre: 'Pérgola del patio, centro', a0: -2.5, a1: 5.5, b0: 34.6, b1: 38.8 },
  { nombre: 'Pérgola del patio, oriente', a0: 8.5, a1: 16.5, b0: 34.6, b1: 38.8 },
] as const

export function disponerXentricZibata(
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
  const rect = (a0: number, b0: number, a1: number, b1: number): Punto[] => {
    const anillo = [aMundo(a0, b0), aMundo(a1, b0), aMundo(a1, b1), aMundo(a0, b1)]
    return [...anillo, anillo[0] as Punto]
  }

  const edificios: EdificioConjunto[] = []
  /** Un bloque de huella conocida, con el frente hacia la calle (-b). */
  const bloque = (
    nombre: string,
    r: { a0: number; a1: number; b0: number; b1: number },
    modelo: number,
    altura: number,
  ): void => {
    edificios.push({
      nombre,
      anillo: rect(r.a0, r.b0, r.a1, r.b1),
      altura,
      tono: 'B',
      modelo,
      ala: {
        frente: aMundo((r.a0 + r.a1) / 2, r.b0),
        mira: vectorMundo([0, -1]),
        largo: r.a1 - r.a0,
        fondo: r.b1 - r.b0,
      },
    })
  }
  for (const t of TORRES) bloque(t.nombre, t, 4, ALTURA_TORRE)

  // Dos hileras de módulos corridos de DESDE a HASTA: el ala comercial al frente y las suites detrás.
  const modulos = (nombre: string, b0: number, fondo: number, modelo: number, altura: number) => {
    const n = Math.max(1, Math.round((HASTA - DESDE) / 7.5))
    const ancho = (HASTA - DESDE) / n
    for (let k = 0; k < n; k++) {
      const a0 = DESDE + k * ancho
      bloque(
        `${nombre}, bahía ${k + 1}`,
        { a0, a1: a0 + ancho, b0, b1: b0 + fondo },
        modelo,
        altura,
      )
    }
  }
  modulos('Ala comercial', FRENTE_ALA, FONDO_ALA, 1, ALTURA_ALA)
  modulos('Suites', FRENTE_ALA + FONDO_ALA + 0.2, FONDO_SUITES, 3, ALTURA_SUITES)

  // Los brazos delanteros miran al estacionamiento (+a el del noroeste, -a el del sureste); los traseros, al patio.
  const brazo = (
    nombre: string,
    r: { a0: number; a1: number; b0: number; b1: number },
    tramos: number,
    modelo: number,
    altura: number,
    haciaMas: boolean,
    punta = false,
  ): void => {
    const paso = (r.b1 - r.b0) / tramos
    const mira = vectorMundo([haciaMas ? 1 : -1, 0])
    // El modelo 5 trae el muro en su costado x = 0, que apunta a `mira` girada un cuarto: se voltea si cae al revés.
    const calle = vectorMundo([0, -1])
    const volteada = calle[1] * mira[0] - calle[0] * mira[1] > 0
    for (let k = 0; k < tramos; k++) {
      const b0 = r.b0 + k * paso
      const cierra = punta && k === 0
      edificios.push({
        nombre: `${nombre}, tramo ${k + 1}`,
        anillo: rect(r.a0, b0, r.a1, b0 + paso),
        altura,
        tono: 'B',
        modelo: cierra ? 5 : modelo,
        ala: {
          frente: aMundo(haciaMas ? r.a1 : r.a0, b0 + paso / 2),
          mira,
          largo: paso,
          fondo: ANCHO_BRAZO,
          espejo: cierra && volteada,
        },
      })
    }
  }
  for (const s of BRAZOS_DELANTEROS)
    for (const [j, sec] of SECCIONES_BRAZO.entries())
      brazo(
        `${s.nombre} ${j + 1}`,
        { ...s, b0: sec.b0, b1: sec.b1 },
        sec.tramos,
        sec.modelo,
        sec.altura,
        s.haciaMas,
        j === 0,
      )
  for (const s of BRAZOS_TRASEROS)
    brazo(s.nombre, { ...s, b0: ESPALDA, b1: FONDO_PLAZA }, 2, 3, ALTURA_SUITES, s.haciaMas)

  // La banqueta y el estacionamiento siguen la calle: `bCalle(a)` es la `b` donde la boca llega pegada a su borde (a 1,97 m del eje).
  const bCalle = (a: number): number =>
    calles.length === 0
      ? CALLE_SIN_DATOS
      : pegarALaCalle((b) => aMundo(a, b), calles, LIBRE_ESTACIONAMIENTO + 0.03, -5, -70)
  /** Puntos a lo largo de `a` de `a0` a `a1`, uno cada 6 m como mucho, con sus dos extremos. */
  const pasos = (a0: number, a1: number): number[] => {
    const n = Math.max(1, Math.ceil((a1 - a0) / 6))
    return Array.from({ length: n + 1 }, (_, k) => a0 + ((a1 - a0) * k) / n)
  }
  const bQuebrada = (a0: number, a1: number, desplazo: number): Punto[] =>
    pasos(a0, a1).map((a): Punto => [a, bCalle(a) + desplazo])
  // El borde interior de la banqueta es recto, paralelo a las hileras de cajones: queda a `ancho` m de la calle en su punto más
  // cercano al ala, así que la banqueta se ensancha donde la calle se aleja. El estacionamiento se arrima a ella a 0,3 m.
  const bInterior = Math.max(...pasos(BANQUETA.a0, BANQUETA.a1).map(bCalle)) + BANQUETA.ancho
  const bordeBanqueta = (a0: number, a1: number): Punto[] => [
    [a0, bInterior + AIRE_BANQUETA],
    [a1, bInterior + AIRE_BANQUETA],
  ]

  // El frente entre los dos brazos (a 0,3 m de cada uno), una cola delante de cada brazo hasta la calle y una pata por
  // acceso del centro, de ancho de calle de servicio, que baja hasta la calzada y se abre en la boca.
  const anilloDelCampo = (): Punto[] => {
    const medio = ANCHO_ACCESO / 2
    const puntos: Punto[] = [
      [CAMPO.a1, CAMPO.b1],
      [CAMPO.a0, CAMPO.b1],
      [CAMPO.a0, COLA.b1],
      [BRAZOS_DELANTEROS[0].a0, COLA.b1],
      [BRAZOS_DELANTEROS[0].a0, COLA.noroeste[0] as number],
      [COLA.aNoroeste, COLA.noroeste[1] as number],
    ]
    let desde = COLA.aNoroeste
    for (const { a } of ACCESOS.filter((x) => x.pata)) {
      puntos.push(
        ...bordeBanqueta(desde, a - medio),
        [a - medio, bCalle(a - medio) + ENSANCHE],
        [a - medio - ENSANCHE, bCalle(a - medio - ENSANCHE)],
        [a, bCalle(a)],
        [a + medio + ENSANCHE, bCalle(a + medio + ENSANCHE)],
        [a + medio, bCalle(a + medio) + ENSANCHE],
      )
      desde = a + medio
    }
    puntos.push(
      ...bordeBanqueta(desde, COLA.aSureste),
      [COLA.aSureste, COLA.sureste[0] as number],
      [BRAZOS_DELANTEROS[1].a1, COLA.sureste[1] as number],
      [BRAZOS_DELANTEROS[1].a1, COLA.b1],
      [CAMPO.a1, COLA.b1],
    )
    return [...puntos, puntos[0] as Punto].map(([a, b]) => aMundo(a, b))
  }
  const banqueta = (a0: number, a1: number): Punto[] => {
    const anillo: Punto[] = [...bQuebrada(a0, a1, 0), [a1, bInterior], [a0, bInterior]]
    return [...anillo, anillo[0] as Punto].map(([a, b]) => aMundo(a, b))
  }

  const suelos: Conjunto['suelos'] = [
    {
      nombre: 'Patio de recreación de las suites',
      anillo: rect(PATIO.a0, PATIO.b0, PATIO.a1, PATIO.b1),
      superficie: 'concreto' as const,
    },
    {
      nombre: 'Alberca de las suites',
      anillo: rect(ALBERCA.a0, ALBERCA.b0, ALBERCA.a1, ALBERCA.b1),
      superficie: 'agua' as const,
    },
    ...BANQUETAS.map(([a0, a1], i) => ({
      nombre: `${BANQUETA.nombre} ${i + 1}`,
      anillo: banqueta(a0, a1),
      superficie: 'concreto' as const,
    })),
    {
      nombre: CAMPO.nombre,
      anillo: anilloDelCampo(),
      superficie: 'estacionamiento' as const,
      rumbo: RUMBO,
      // Las hileras corren paralelas a la banqueta y al ala, no hacia el lado inclinado de la cola del noroeste.
      rumboFijo: true,
      // Las torres que quedan dentro del frente son obstáculos para los cajones.
      huecos: TORRES.filter((t) => t.a0 > CAMPO.a0 && t.a1 < CAMPO.a1 && t.b1 < CAMPO.b1).map((t) =>
        rect(t.a0, t.b0, t.a1, t.b1),
      ),
      accesos: ACCESOS.map(({ a, b }) => aMundo(a, Number.isNaN(b) ? bCalle(a) : b)),
    },
  ]

  // Guardas.
  const cuatro = (anillo: readonly Punto[]): Punto[] => anillo.slice(0, 4)
  for (const [i, a] of edificios.entries())
    for (const b of edificios.slice(i + 1))
      if (seMontan(cuatro(a.anillo), cuatro(b.anillo), -MONTADO_MAXIMO))
        throw new Error(`xentric zibatá: "${a.nombre}" y "${b.nombre}" se montan`)
  // Una torre dentro del estacionamiento es un hueco suyo, no un choque.
  for (const s of suelos)
    for (const e of edificios)
      if (!(s.huecos && e.modelo === 4) && seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`xentric zibatá: "${s.nombre}" se monta sobre "${e.nombre}"`)
  for (const [i, s] of suelos.entries())
    for (const t of suelos.slice(i + 1))
      if (
        !(s.superficie === 'concreto' && t.superficie === 'agua') &&
        seMontanPoligonos(s.anillo, t.anillo)
      )
        throw new Error(`xentric zibatá: "${s.nombre}" se monta sobre "${t.nombre}"`)
  const pergolas = PERGOLAS.map((p) => ({ nombre: p.nombre, anillo: rect(p.a0, p.b0, p.a1, p.b1) }))
  for (const p of pergolas)
    for (const e of edificios)
      if (seMontan(cuatro(p.anillo), cuatro(e.anillo), 0))
        throw new Error(`xentric zibatá: "${p.nombre}" se monta sobre "${e.nombre}"`)
  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  for (const e of edificios) {
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(
        `xentric zibatá: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`,
      )
    if (calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], e.anillo))))
      throw new Error(`xentric zibatá: una calle cruza "${e.nombre}"`)
  }
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO)
    )
      throw new Error(
        `xentric zibatá: "${s.nombre}" queda a menos de ${LIBRE_ESTACIONAMIENTO} m de una calle`,
      )
  // Una calle que se conserva no puede entrar en un estacionamiento (el borde solo mide la cercanía).
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      calles.some((c) => c.some((q) => puntoEnPoligono(q[0], q[1], s.anillo)))
    )
      throw new Error(`xentric zibatá: una calle entra en "${s.nombre}"`)
  for (const pieza of [...edificios.map((e) => e.anillo), ...suelos.map((s) => s.anillo)])
    for (const z of vecinas)
      if (
        muestras(pieza).some(
          (q) => distancia(q, z) < LIBRE_VECINA || puntoEnPoligono(q[0], q[1], z),
        )
      )
        throw new Error('xentric zibatá: una pieza queda a menos de 2 m de un edificio vecino')

  const esquinas = [...edificios, ...suelos].flatMap((p) => p.anillo.slice(0, -1))
  return {
    edificios,
    suelos,
    pergolas,
    andadores: [],
    arboles: [],
    contorno: casco(esquinas, MARGEN_CONTORNO),
  }
}
