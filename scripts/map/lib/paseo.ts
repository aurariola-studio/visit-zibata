/**
 * Paseo Zibatá (data/geographic/conjuntos.json, `tipo: "paseo"`): plaza comercial de dos pabellones frente a frente
 * con un andador central que sale de la avenida, zonas peatonales tras ellos, estacionamientos a los lados y un edificio de dos niveles que los rodea por atrás y por el poniente. La
 * disposición se escribe en un marco (a, b) propio: `a` corre a lo largo del frente (de oriente a poniente) y `b` entra
 * al terreno, desde la avenida. Las medidas salen de la única huella abierta del pabellón del poniente (Overture,
 * 26 x 25 m), de la ubicación de los locales y de las fotos del propietario. Es una disposición plausible, no un
 * levantamiento: el pabellón del oriente es su reflejo; el resto sigue la marca del propietario sobre una captura (edificios de dos niveles de la misma altura, zonas peatonales y el OXXO de un piso) y es un estimado.
 *
 * Guardas que fallan el build en vez de dibujar algo encimado: ninguna pieza se monta sobre otra, ninguna pisa una
 * calle que se conserve ni al edificio vecino (el banco), y ningún estacionamiento cae sobre un edificio.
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

const ALTURA = 2 * PISO + 0.7
const ALTURA_OXXO = PISO + 0.6
const MONTADO_MAXIMO = 0.3
const LIBRE_EDIFICIO = 1.5
/** Una boca de acceso llega hasta el borde de la calzada (la calle dibujada mide unos 3,7 m de ancho). */
const LIBRE_ESTACIONAMIENTO = 1.9
const LIBRE_VECINA = 2
const MARGEN_CONTORNO = 3
/** Los pabellones frente a frente (la huella abierta es la del poniente; el otro es su reflejo). */
const PABELLONES: readonly {
  nombre: string
  a0: number
  a1: number
  b0: number
  b1: number
  mira: Punto
}[] = [
  { nombre: 'Pabellón poniente', a0: -1, a1: 26, b0: 23, b1: 48, mira: [-1, 0] },
  { nombre: 'Pabellón oriente', a0: -37, a1: -10, b0: 23, b1: 48, mira: [1, 0] },
]
/**
 * Edificios de bahías, todos de dos niveles y de la misma altura que los pabellones: el del fondo (a lo largo de `a`),
 * el ala del poniente (a lo largo de `b`) y el remate del oriente. `desde` y `hasta` son los extremos de la línea del
 * frente; el cuerpo crece hacia el lado contrario de `mira`.
 */
const ALAS: readonly {
  nombre: string
  desde: Punto
  hasta: Punto
  mira: Punto
  fondo: number
  ancho: number
}[] = [
  {
    nombre: 'Edificio del fondo',
    desde: [-47, 53],
    hasta: [31, 53],
    mira: [0, -1],
    fondo: 13.5,
    ancho: 7.5,
  },
  {
    nombre: 'Ala poniente',
    desde: [31, 13],
    hasta: [31, 66.5],
    mira: [-1, 0],
    fondo: 13.5,
    ancho: 7.5,
  },
  {
    nombre: 'Remate oriente',
    desde: [-59, 45.5],
    hasta: [-47, 45.5],
    mira: [0, -1],
    fondo: 21,
    ancho: 6,
  },
]
/** El OXXO, de un piso, pegado al remate del oriente (su pin queda dentro). Mira al poniente de la calle (hacia -a), no al frente. */
const OXXO = { a0: -72, a1: -60, b0: 49, b1: 61 }
/**
 * Las zonas peatonales: la banqueta que corre junto a la avenida y su curva del oriente (entre ellas y la calzada queda la
 * ciclovía, que no se dibuja), el andador entre los pabellones, el corredor tras ellos y el que los separa del ala del poniente.
 */
const ANDADORES = [
  { nombre: 'Andador central', a0: -9.8, a1: -1.2, b0: -9, b1: 48.1 },
  { nombre: 'Banqueta de la avenida', a0: -60, a1: 29, b0: -16, b1: -9.2 },
  { nombre: 'Banqueta del oriente', a0: -75, a1: -70.5, b0: 2, b1: 26 },
  { nombre: 'Corredor del fondo', a0: -46.8, a1: 30.8, b0: 48.2, b1: 52.8 },
  { nombre: 'Corredor del poniente', a0: 26.2, a1: 30.8, b0: 23, b1: 47.8 },
] as const
/** El frente del banco es peatonal, hasta la avenida, y dobla por su costado oriente hasta su pared. */
const banquetaDelBanco = ({ enB }: Avenida): readonly Punto[] => [
  // El chaflán sigue el de la boca del estacionamiento vecino.
  [44.32, enB(44.3) + 2.22],
  [46.53, enB(46.5) + 0.01],
  [62.8, enB(62.8)],
  [62.8, -9.25],
  [48.1, -9.25],
  [48.1, 8.8],
  [44.32, 8.8],
]
/**
 * Estacionamientos, cada uno una zona completa (el generador pone cajones, calles de servicio, medianas e islas). Se escriben como
 * polígonos en (a, b), que llegan hasta el borde de cada construcción, de la calle y de los andadores peatonales (a medio metro o menos): el del oriente rodea el frente y el costado (una L) y llega con una garganta hasta la calle del poniente, el del
 * poniente baja con otra hasta la avenida, y el del OXXO es el suyo, hasta la calle. `accesos` son los puntos de su borde por donde
 * entran y salen los autos, según la marca del propietario (un estimado). Las calles de servicio de OpenStreetMap de la plaza no se
 * usan: el generador las reemplaza.
 */
const CAMPOS: readonly {
  nombre: string
  puntos: (avenida: Avenida) => readonly Punto[]
  accesos: (avenida: Avenida) => readonly Punto[]
  /** Dónde no van cajones (anillo cerrado). */
  sinCajones?: readonly Punto[]
}[] = [
  {
    nombre: 'Estacionamiento del frente y el costado, oriente',
    puntos: ({ enA }) => [
      [-70, 45],
      [-37.6, 45],
      [-37.6, 22.7],
      [-10.3, 22.7],
      [-10.3, -9],
      [-70, -9],
      [-70, 29.2],
      [-81.3, 29.2],
      [enA(27.4), 27.4],
      [enA(32.5), 32.5],
      [enA(37.6), 37.6],
      [-81.3, 35.8],
      [-70, 35.8],
    ],
    accesos: ({ enA }) => [[enA(32.5), 32.5]],
  },
  {
    nombre: 'Estacionamiento del frente, poniente',
    puntos: ({ enB }) => [
      [-0.7, -9],
      [36.3, -9],
      [36.3, enB(36.3) + 2.2],
      [34.1, enB(34.1)],
      [40.3, enB(40.3)],
      [46.5, enB(46.5)],
      [44.3, enB(44.3) + 2.2],
      [44.3, 11.5],
      [30.6, 11.5],
      [30.6, 22.7],
      [-0.7, 22.7],
    ],
    accesos: ({ enB }) => [[40.3, enB(40.3)]],
  },
  {
    nombre: 'Estacionamiento del OXXO',
    // Todo su frente se abre a la avenida; los puntos intermedios siguen la curva. Sin calle de acceso: en un lote tan
    // chico no dejaría sitio a ningún cajón.
    puntos: ({ enA }) => [
      [enA(43.5), 43.5],
      [-72.5, 43.5],
      [-72.5, 63],
      ...[63, 58, 53, 48].map((b): Punto => [enA(b), b]),
    ],
    accesos: () => [],
  },
  {
    // Atrás del banco y por su costado poniente, por donde entra desde la avenida. El fondo es un estimado. Sin
    // `accesos`: el eje que dibuja el generador se veía como una raya suelta.
    nombre: 'Estacionamiento del banco',
    puntos: ({ enB }) => [
      [44.7, 8.9],
      [62.9, 8.9],
      [62.9, enB(62.9)],
      [69.5, enB(69.5)],
      [69.5, 30],
      [44.7, 30],
    ],
    accesos: () => [],
    // La entrada queda libre.
    sinCajones: [
      [60, -30],
      [72, -30],
      [72, 7],
      [60, 7],
      [60, -30],
    ],
  },
]
/**
 * Dónde queda la avenida frente a las bocas de los accesos: `enA(b)` es la `a` donde llega la boca del oriente (que mira a -a) y
 * `enB(a)` la `b` donde llega la del poniente (que mira a -b), a LIBRE_ESTACIONAMIENTO m del eje, pegadas a ella. Sin calles
 * (en las pruebas) valen las del plano original.
 */
interface Avenida {
  enA: (b: number) => number
  enB: (a: number) => number
}
/** La sucursal bancaria del poniente (conjuntos.json, `banco-bbva`), en (a, b): la plaza la rodea sin pisarla. Si el banco se mueve, se mueven con él esta copia, su banqueta y su estacionamiento. */
const BANCO: readonly Punto[] = [
  [48.2, -9.2],
  [62.8, -9.2],
  [62.8, 8.8],
  [48.2, 8.8],
]
/** El frente corre a 143,2 grados desde el este: hacia ahí corren las hileras. */
const RUMBO = 143.2

export function disponerPaseo(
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

  const libre = LIBRE_ESTACIONAMIENTO + 0.03
  const avenida: Avenida =
    calles.length === 0
      ? { enA: () => -83.9, enB: () => -18.5 }
      : {
          enA: (b) => pegarALaCalle((a) => aMundo(a, b), calles, libre, -75, -110),
          enB: (a) => pegarALaCalle((b) => aMundo(a, b), calles, libre, -9, -40),
        }

  const edificios: EdificioConjunto[] = []
  for (const p of PABELLONES) {
    const largo = p.b1 - p.b0
    const fondo = p.a1 - p.a0
    // El frente es el lado hacia el andador; el cuerpo crece hacia el lado contrario.
    const frente: Punto = [p.mira[0] > 0 ? p.a1 : p.a0, (p.b0 + p.b1) / 2]
    edificios.push({
      nombre: p.nombre,
      anillo: rect(p.a0, p.b0, p.a1, p.b1),
      altura: ALTURA,
      tono: 'B',
      modelo: 0,
      ala: {
        frente: aMundo(frente[0], frente[1]),
        mira: vectorMundo(p.mira),
        largo,
        fondo,
        espejo: p.mira[0] > 0,
      },
    })
  }

  for (const ala of ALAS) {
    const largoAla = Math.hypot(ala.hasta[0] - ala.desde[0], ala.hasta[1] - ala.desde[1])
    const dir: Punto = [
      (ala.hasta[0] - ala.desde[0]) / largoAla,
      (ala.hasta[1] - ala.desde[1]) / largoAla,
    ]
    const n = Math.max(1, Math.round(largoAla / ala.ancho))
    const ancho = largoAla / n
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
        altura: ALTURA,
        tono: 'B',
        modelo: 1,
        ala: {
          frente: punto(ancho / 2, 0),
          mira: vectorMundo(ala.mira),
          largo: ancho,
          fondo: ala.fondo,
        },
      })
    }
  }

  edificios.push({
    nombre: 'OXXO',
    anillo: rect(OXXO.a0, OXXO.b0, OXXO.a1, OXXO.b1),
    altura: ALTURA_OXXO,
    tono: 'B',
    modelo: 2,
    ala: {
      frente: aMundo(OXXO.a0, (OXXO.b0 + OXXO.b1) / 2),
      mira: vectorMundo([-1, 0]),
      largo: OXXO.b1 - OXXO.b0,
      fondo: OXXO.a1 - OXXO.a0,
    },
  })

  const frenteDelBanco = banquetaDelBanco(avenida)
  const suelos: Conjunto['suelos'] = [
    ...ANDADORES.map((d) => ({
      nombre: d.nombre,
      anillo: rect(d.a0, d.b0, d.a1, d.b1),
      superficie: 'concreto' as const,
    })),
    {
      nombre: 'Banqueta del banco',
      anillo: [...frenteDelBanco, frenteDelBanco[0] as Punto].map(([a, b]) => aMundo(a, b)),
      superficie: 'concreto' as const,
    },
    ...CAMPOS.map((c) => {
      const puntos = c.puntos(avenida)
      const anillo = [...puntos, puntos[0] as Punto].map(([a, b]) => aMundo(a, b))
      return {
        nombre: c.nombre,
        anillo,
        superficie: 'estacionamiento' as const,
        rumbo: RUMBO,
        accesos: c.accesos(avenida).map(([a, b]) => aMundo(a, b)),
        ...(c.sinCajones ? { huecos: [c.sinCajones.map(([a, b]) => aMundo(a, b))] } : {}),
      }
    }),
  ]

  // Guardas.
  const cuatro = (anillo: readonly Punto[]): Punto[] => anillo.slice(0, 4)
  for (const [i, a] of edificios.entries())
    for (const b of edificios.slice(i + 1))
      if (seMontan(cuatro(a.anillo), cuatro(b.anillo), -MONTADO_MAXIMO))
        throw new Error(`paseo: "${a.nombre}" y "${b.nombre}" se montan`)
  for (const s of suelos)
    for (const e of edificios)
      if (seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`paseo: "${s.nombre}" se monta sobre "${e.nombre}"`)
  for (const [i, s] of suelos.entries())
    for (const t of suelos.slice(i + 1))
      if (seMontanPoligonos(s.anillo, t.anillo))
        throw new Error(`paseo: "${s.nombre}" se monta sobre "${t.nombre}"`)
  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  for (const e of edificios) {
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(`paseo: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
    if (calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], e.anillo))))
      throw new Error(`paseo: una calle cruza "${e.nombre}"`)
  }
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO)
    )
      throw new Error(
        `paseo: "${s.nombre}" queda a menos de ${LIBRE_ESTACIONAMIENTO} m de una calle`,
      )
  // Una calle que se conserva no puede entrar en un estacionamiento (el borde solo mide la cercanía).
  for (const s of suelos)
    if (
      s.superficie === 'estacionamiento' &&
      calles.some((c) => c.some((q) => puntoEnPoligono(q[0], q[1], s.anillo)))
    )
      throw new Error(`paseo: una calle entra en "${s.nombre}"`)
  const banco = [...BANCO.map(([a, b]) => aMundo(a, b))]
  banco.push(banco[0] as Punto)
  for (const pieza of [...edificios.map((e) => e.anillo), ...suelos.map((s) => s.anillo)]) {
    for (const z of vecinas)
      if (
        muestras(pieza).some(
          (q) => distancia(q, z) < LIBRE_VECINA || puntoEnPoligono(q[0], q[1], z),
        )
      )
        throw new Error('paseo: una pieza queda a menos de 2 m de un edificio vecino')
    // Al banco el suelo sí lo toca, pero nada se le monta.
    if (seMontanPoligonos(pieza, banco)) throw new Error('paseo: una pieza se monta sobre el banco')
  }

  const esquinas = [...edificios, ...suelos].flatMap((p) => p.anillo.slice(0, -1))
  return {
    edificios,
    suelos,
    pergolas: [],
    andadores: [],
    arboles: [],
    contorno: casco(esquinas, MARGEN_CONTORNO),
  }
}
