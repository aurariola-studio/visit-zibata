/**
 * Las esculturas de las rotondas, solo visuales y sin marcador. La azul (Paseo de las Pitahayas, frente a MOL
 * Pitahaya) son cinco cintas, cada una con su altura, su curvatura, su ancho, su giro y su torsión (junto al suelo la cinta se acuesta).
 *
 * Todo se genera aquí, en el navegador, con superficies lisas: cero bytes de datos y unos pocos de código. Es una
 * versión parecida, no un modelo medido: las curvas se trazaron sobre dos fotos (el seto tapa el pie de la escultura, y por eso las cintas bajan hasta el suelo por debajo de lo que se ve) del propietario (a unos 30 píxeles por
 * metro) y el giro de cada plano es una suposición.
 *
 * La roja (Glorieta Pitahayas) son tres hojas curvas en dos rojos, sacadas de fotos del propietario.
 *
 * Unidades en metros locales (este, norte, altura) alrededor del centro de cada escultura.
 */

export interface Cinta {
  /** Giro del plano de la cinta respecto a la foto de frente, en grados. */
  az: number
  /** Desplazamiento del plano a lo largo de su normal. */
  v: number
  espesor: number
  /** Puntos de la línea media, de a cuatro: u, z, ancho en el plano y torsión en grados (0 de pie, 90 acostada). */
  puntos: number[]
}

// biome-ignore format: una cinta por línea
export const CINTAS: Cinta[] = [
  // La alta de la izquierda, con la punta de flecha.
  { az: 20, v: 0, espesor: 0.45, puntos: [-0.1, 14.6, 0.3, 0, -0.8, 13.2, 1.9, 0, -1.9, 11.1, 2.0, 0, -3.0, 8.7, 1.6, 0, -3.5, 6.3, 1.4, 0, -3.6, 4.0, 1.4, 0, -3.0, 2.0, 1.4, 0, -1.9, 0.6, 1.4, 0, -0.9, 0.0, 1.4, 10, -0.2, -1.0, 1.4, 10] },
  // La aleta baja de la izquierda, acostada sobre el suelo.
  { az: 20, v: 2.3, espesor: 0.35, puntos: [-0.9, 0.0, 1.7, 10, -2.5, 0.2, 2.3, 40, -4.6, 0.7, 2.6, 70, -6.5, 1.4, 2.0, 80] },
  // La esbelta del centro.
  { az: 51, v: 1.7, espesor: 0.4, puntos: [-0.35, -1.0, 1.2, 0, -0.3, 2.0, 1.2, 0, -0.4, 5.0, 1.1, 0, -0.2, 7.6, 1.0, 0, 0.5, 10.1, 0.9, 0, 1.2, 11.8, 0.5, 0] },
  // La diagonal: arranca arriba a la izquierda y baja al centro.
  { az: -3, v: -2.4, espesor: 0.4, puntos: [-4.3, 9.1, 0.5, 0, -2.6, 8.3, 1.2, 0, -1.2, 7.1, 1.3, 0, -0.2, 5.3, 1.3, 0, 0.3, 3.3, 1.1, 0, 0.3, 1.3, 0.9, 0, 0.3, -1.0, 0.9, 0] },
  // La "C" grande de abajo: la punta plana arriba a la derecha, el arco, y la cola larga que se acuesta.
  { az: -25, v: 1, espesor: 0.4, puntos: [4.8, 5.7, 0.7, 45, 3.0, 5.2, 1.1, 20, 1.2, 4.2, 1.4, 0, 0.0, 2.5, 1.4, 0, -0.3, 1.2, 1.3, 0, 0.5, -0.3, 1.2, 0, 2.3, -0.6, 1.1, 10, 4.6, -0.1, 1.3, 40, 6.6, 1.7, 2.0, 70, 7.8, 2.0, 2.3, 80] },
]

const POR_TRAMO = 8
/** De lejos se veía delgada: las cintas se ensanchan y engruesan sobre lo trazado en las fotos. */
const MAS_ANCHO = 1.4
const MAS_GRUESO = 1.5
/** Las cintas se trazaron desde la copa del seto, que tapa su pie: la base real está esta altura más abajo (metros). */
const BASE = 1
/** Todas las esculturas de glorieta miden lo mismo, cinco pisos (pedido del propietario, 2026-12-14). */
export const ALTURA_ESCULTURA_M = 15
const RAD = Math.PI / 180

type V3 = [number, number, number]

/** Spline de Catmull-Rom entre `b` y `c`, con `a` y `d` de vecinos. */
function catmull(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 *
    (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
  )
}

export interface Escultura {
  /** Centro y giro: tienen que coincidir con `esculturas` de data/geographic/volumenes-propios.json. */
  lng0: number
  lat0: number
  rumbo: number
  /** Cuánto se ensanchan, engruesan y suben las cintas sobre lo trazado. */
  ancho: number
  grueso: number
  base: number
  /** Altura de lo trazado con eso puesto: de ahí sale la escala, pareja en los tres ejes. */
  alto: number
  /** Las cintas de cada color (rojo, verde y azul de 0 a 1). */
  partes: { color: [number, number, number]; cintas: Cinta[] }[]
}

// biome-ignore format: una cinta por línea
export const ESCULTURAS: Record<'rotonda-pitahayas' | 'rotonda-roja', Escultura> = {
  'rotonda-pitahayas': {
    lng0: -100.335413, lat0: 20.676722, rumbo: 0, ancho: MAS_ANCHO, grueso: MAS_GRUESO, base: BASE, alto: 15.7,
    partes: [{ color: [0.3, 0.64, 0.92], cintas: CINTAS }],
  },
  'rotonda-roja': {
    lng0: -100.330712, lat0: 20.675225, rumbo: 0, ancho: 1, grueso: 1, base: 0, alto: 10.21,
    partes: [
      // La vela grande, clara: sube curvándose y termina en punta.
      { color: [0.9, 0.38, 0.33], cintas: [
        { az: 0, v: 0, espesor: 0.3, puntos: [-2.6, 0, 0.2, 0, -2.2, 2.2, 1.6, 0, -1.3, 4.6, 2.4, 0, -0.1, 6.8, 2.4, 0, 1.5, 8.5, 1.5, 0, 3.4, 9.4, 0.05, 0] },
      ] },
      // La llama y la hoja delgada, oscuras, que se cruzan detrás de la vela.
      { color: [0.72, 0.14, 0.1], cintas: [
        { az: 35, v: 1, espesor: 0.3, puntos: [2, 0, 0.7, 0, 2.1, 2.6, 1.3, 0, 1.2, 4.6, 1.8, 0, 0.6, 6.6, 1.0, 0, 0.0, 8.4, 0.8, 0, -0.5, 10.2, 0.05, 0] },
        { az: -30, v: -1.1, espesor: 0.25, puntos: [-0.6, 0, 0.5, 0, 0.2, 2.0, 1.0, 0, 1.4, 3.6, 1.1, 0, 2.4, 5.4, 0.8, 0, 2.7, 7.2, 0.05, 0] },
      ] },
    ],
  },
}

/** Triángulos con normales: x, y, z, nx, ny, nz por vértice, sin índices. */
export function mallaDeEscultura(de: Escultura, cintas: readonly Cinta[]): Float32Array {
  const { rumbo } = de
  const escala = ALTURA_ESCULTURA_M / de.alto
  const out: number[] = []
  for (const cinta of cintas) {
    const giro = (cinta.az + rumbo) * RAD
    const [c, s] = [Math.cos(giro), Math.sin(giro)]
    // Lo trazado sobre la foto es la proyección: en un plano girado, u real = u de la foto / cos(az).
    const alarga = Math.min(1 / Math.abs(Math.cos(cinta.az * RAD)), 2.2)
    const e = (cinta.espesor * de.grueso) / 2
    const n = cinta.puntos.length / 4
    const punto = (k: number): number[] => {
      const i = Math.min(Math.max(k, 0), n - 1) * 4
      return cinta.puntos.slice(i, i + 4)
    }
    // Estaciones: la línea media (u, z), el ancho y la torsión, suavizados entre los puntos.
    const lineas: number[][] = []
    for (let k = 0; k < n - 1; k++) {
      for (let i = 0; i < POR_TRAMO + (k === n - 2 ? 1 : 0); i++) {
        const t = i / POR_TRAMO
        const [a, b, cc, d] = [punto(k - 1), punto(k), punto(k + 1), punto(k + 2)]
        lineas.push(
          [0, 1, 2, 3].map((q) => catmull(a?.[q] ?? 0, b?.[q] ?? 0, cc?.[q] ?? 0, d?.[q] ?? 0, t)),
        )
      }
    }
    const estaciones = lineas.map((l, i) => {
      const a = lineas[Math.max(i - 1, 0)] as number[]
      const b = lineas[Math.min(i + 1, lineas.length - 1)] as number[]
      const [tu, tz] = [((b[0] ?? 0) - (a[0] ?? 0)) * alarga, (b[1] ?? 0) - (a[1] ?? 0)]
      const lt = Math.hypot(tu, tz) || 1
      // Normal en el plano (la tangente girada 90 grados) y, con la torsión, el ancho y el grosor en 3D.
      const [nu, nz] = [-tz / lt, tu / lt]
      const [cr, sr] = [Math.cos((l[3] ?? 0) * RAD), Math.sin((l[3] ?? 0) * RAD)]
      return {
        centro: [(l[0] ?? 0) * alarga, cinta.v, (l[1] ?? 0) + de.base] as V3,
        medio: (Math.max(l[2] ?? 0, 0.05) * de.ancho) / 2,
        ancho: [cr * nu, sr, cr * nz] as V3,
        grueso: [-sr * nu, cr, -sr * nz] as V3,
        tangente: [tu / lt, 0, tz / lt] as V3,
      }
    })
    type Estacion = (typeof estaciones)[number]
    const mundo = (p: V3): V3 => [
      (p[0] * c - p[1] * s) * escala,
      (p[0] * s + p[1] * c) * escala,
      Math.max(0, p[2]) * escala,
    ]
    const dir = (p: V3, k = 1): V3 => [
      (p[0] * c - p[1] * s) * k,
      (p[0] * s + p[1] * c) * k,
      p[2] * k,
    ]
    const esquina = (st: Estacion, sd: number, sg: number): V3 =>
      mundo([
        st.centro[0] + sd * st.medio * st.ancho[0] + sg * e * st.grueso[0],
        st.centro[1] + sd * st.medio * st.ancho[1] + sg * e * st.grueso[1],
        st.centro[2] + sd * st.medio * st.ancho[2] + sg * e * st.grueso[2],
      ])
    const cuadro = (v: [V3, V3][]): void => {
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [p, nrm] = v[k] as [V3, V3]
        out.push(...p, ...nrm)
      }
    }
    for (let i = 0; i < estaciones.length - 1; i++) {
      const [a, b] = [estaciones[i], estaciones[i + 1]] as [Estacion, Estacion]
      // Caras grandes (el frente y el dorso de la cinta) y cantos, con la normal de cada estación.
      for (const sg of [1, -1]) {
        cuadro([
          [esquina(a, -1, sg), dir(a.grueso, sg)],
          [esquina(a, 1, sg), dir(a.grueso, sg)],
          [esquina(b, 1, sg), dir(b.grueso, sg)],
          [esquina(b, -1, sg), dir(b.grueso, sg)],
        ])
      }
      for (const sd of [1, -1]) {
        cuadro([
          [esquina(a, sd, -1), dir(a.ancho, sd)],
          [esquina(a, sd, 1), dir(a.ancho, sd)],
          [esquina(b, sd, 1), dir(b.ancho, sd)],
          [esquina(b, sd, -1), dir(b.ancho, sd)],
        ])
      }
    }
    // Tapas de los dos extremos, con la normal a lo largo de la cinta.
    for (const [st, signo] of [
      [estaciones[0], -1],
      [estaciones[estaciones.length - 1], 1],
    ] as [Estacion, number][]) {
      const nrm = dir(st.tangente, signo)
      cuadro([
        [esquina(st, -1, -1), nrm],
        [esquina(st, 1, -1), nrm],
        [esquina(st, 1, 1), nrm],
        [esquina(st, -1, 1), nrm],
      ])
    }
  }
  return new Float32Array(out)
}
