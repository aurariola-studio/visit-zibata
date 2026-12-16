/**
 * La malla de cada forma de planta, en unidades propias: x e y en radios de copa, z en alturas (0 a 1). La capa las
 * escala con el radio y la altura de cada planta, así que nada puede pasar de z = 1: la copa mide lo que dice el dato.
 *
 * Tres niveles de detalle: 0 de lejos (copa de 20 caras), 1 copa lisa de 80 caras y 2 copa en racimos.
 */
import type { Planta } from './flora.ts'

type V3 = [number, number, number]

/** Vértices sueltos, nueve flotantes cada uno: posición, normal y color. */
export const FLOATS_DE_PLANTA = 9
const TRONCO = '#735a45'

const T = (1 + Math.sqrt(5)) / 2
const unit = ([x, y, z]: V3): V3 => {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}
function icosfera(subdivisiones: number): { v: V3[]; f: V3[] } {
  const v = (
    [
      [-1, T, 0],
      [1, T, 0],
      [-1, -T, 0],
      [1, -T, 0],
      [0, -1, T],
      [0, 1, T],
      [0, -1, -T],
      [0, 1, -T],
      [T, 0, -1],
      [T, 0, 1],
      [-T, 0, -1],
      [-T, 0, 1],
    ] as V3[]
  ).map(unit)
  // biome-ignore format: caras del icosaedro
  let f: V3[] = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]
  for (let s = 0; s < subdivisiones; s++) {
    const memo = new Map<string, number>()
    const medio = (a: number, b: number): number => {
      const clave = a < b ? `${a}_${b}` : `${b}_${a}`
      let i = memo.get(clave)
      if (i === undefined) {
        const [p, q] = [v[a] as V3, v[b] as V3]
        i = v.push(unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]])) - 1
        memo.set(clave, i)
      }
      return i
    }
    f = f.flatMap(([a, b, c]): V3[] => {
      const [ab, bc, ca] = [medio(a, b), medio(b, c), medio(c, a)]
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ]
    })
  }
  return { v, f }
}
const ESFERAS = [icosfera(0), icosfera(1)] as const

const azar = (a: number, b: number, c: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return s - Math.floor(s)
}
const rgb = (hex: string): V3 =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as V3

interface Opciones {
  /** Cuánto del radio vertical queda por debajo del centro (1 entero, 0,3 achatado). */
  abajo?: number
  ruido?: number
  /** Las puntas de abajo cuelgan (pirul). */
  caida?: number
  semilla?: number
  /** Grosor en planta respecto del ancho (1 redondo, 0,25 una penca) y hacia dónde mira, en radianes. */
  grueso?: number
  giro?: number
}

export function mallaDePlanta(planta: Planta, nivel: 0 | 1 | 2): Float32Array {
  const datos: number[] = []
  const { color, flor, forma } = planta
  const triangulo = (p: V3[], n: V3[], c: V3): void => {
    p.forEach((q, i) => {
      datos.push(q[0], q[1], Math.min(1, Math.max(0, q[2])), ...(n[i] as V3), ...c)
    })
  }

  /** Masa de follaje: elipsoide arrugado de radio `rx` en planta y `rz` en vertical. */
  const masa = (c: V3, rx: number, rz: number, base: string, o: Opciones = {}): void => {
    const { v, f } = ESFERAS[nivel === 0 ? 0 : 1]
    const s = o.semilla ?? 1
    const ruido = o.ruido ?? 0.3
    const grueso = o.grueso ?? 1
    const [cos, sen] = [Math.cos(o.giro ?? 0), Math.sin(o.giro ?? 0)]
    const girar = (x: number, y: number, z: number): V3 => [x * cos - y * sen, x * sen + y * cos, z]
    const pts = v.map((p): V3 => {
      const n = azar(p[0] * 2 + s, p[1] * 2, p[2] * 2)
      const k = 1 + ruido * (n - 0.5)
      let z = p[2] < 0 ? p[2] * (o.abajo ?? 1) : p[2]
      let ancho = 1
      if (o.caida && p[2] < 0.1) {
        ancho = 1.1
        z -= o.caida * n
      }
      const [x, y] = girar(p[0] * rx * k * ancho, p[1] * rx * k * ancho * grueso, 0)
      return [c[0] + x, c[1] + y, c[2] + z * rz * k]
    })
    // Un solo color por masa, con un leve cambio de tono por cara: salpicar flores en las caras se veía a parches.
    const col = rgb(base)
    f.forEach((cara, i) => {
      const tono = 0.92 + 0.16 * azar(i, s, 1)
      triangulo(
        cara.map((j) => pts[j] as V3),
        cara.map((j) => girar(v[j]?.[0] ?? 0, (v[j]?.[1] ?? 0) / grueso, v[j]?.[2] ?? 0)),
        col.map((x) => x * tono) as V3,
      )
    })
  }

  /** Tronco, rama o brazo: prisma de `lados` caras entre dos puntos, sin tapas. */
  const rama = (a: V3, b: V3, r0: number, r1: number, base = TRONCO, lados = 5): void => {
    const c = rgb(base)
    for (let k = 0; k < lados; k++) {
      const [u, w] = [(k / lados) * 2 * Math.PI, ((k + 1) / lados) * 2 * Math.PI]
      const q = (p: V3, ang: number, r: number): V3 => [
        p[0] + Math.cos(ang) * r,
        p[1] + Math.sin(ang) * r,
        p[2],
      ]
      const [nu, nw]: V3[] = [
        [Math.cos(u), Math.sin(u), 0],
        [Math.cos(w), Math.sin(w), 0],
      ]
      triangulo([q(a, u, r0), q(a, w, r0), q(b, w, r1)], [nu as V3, nw as V3, nw as V3], c)
      triangulo([q(a, u, r0), q(b, w, r1), q(b, u, r1)], [nu as V3, nw as V3, nu as V3], c)
    }
  }

  /** Hoja rígida (maguey, yuca): una púa de tres caras desde `a` hasta la punta `b`. */
  const pua = (a: V3, b: V3, ancho: number, base: string): void => {
    const col = rgb(base)
    const lado = [0, 1, 2].map((k): V3 => {
      const u = (k / 3) * 2 * Math.PI
      return [a[0] + Math.cos(u) * ancho, a[1] + Math.sin(u) * ancho, a[2]]
    })
    lado.forEach((p, k) => {
      const q = lado[(k + 1) % 3] as V3
      const n = unit([(p[0] + q[0]) / 2 - a[0], (p[1] + q[1]) / 2 - a[1], 0.6])
      triangulo([p, q, b], [n, n, n], col)
    })
  }

  const horquilla = (alto: number): void => {
    rama([0, 0, 0], [0, 0, alto * 0.55], 0.09, 0.07)
    rama([0, 0, alto * 0.5], [-0.4, 0, alto], 0.06, 0.035, TRONCO, 4)
    rama([0, 0, alto * 0.5], [0.4, 0.1, alto], 0.06, 0.035, TRONCO, 4)
  }
  /** La copa: lisa en los niveles 0 y 1; en el 2, los racimos. */
  const copa = (lisa: () => void, racimos: [V3, number, number][], o: Opciones = {}): void => {
    if (nivel < 2) lisa()
    else
      racimos.forEach(([c, rx, rz], i) => {
        masa(c, rx, rz, color, { ruido: 0.45, ...o, semilla: i * 5 + 2 })
      })
  }

  switch (forma) {
    case 'ancha':
      horquilla(0.68)
      copa(
        () => masa([0, 0, 0.77], 1, 0.2, color, { abajo: 0.6, semilla: 4 }),
        [
          [[-0.5, 0, 0.76], 0.55, 0.14],
          [[0.5, 0.1, 0.74], 0.56, 0.14],
          [[0, -0.3, 0.8], 0.55, 0.15],
          [[0.05, 0.32, 0.84], 0.55, 0.14],
        ],
        { abajo: 0.6 },
      )
      break
    case 'redonda':
      rama([0, 0, 0], [0, 0, 0.52], 0.09, 0.07)
      copa(
        () => masa([0, 0, 0.68], 1, 0.28, color, { ruido: 0.2, semilla: 9 }),
        [
          [[-0.4, 0, 0.62], 0.62, 0.2],
          [[0.44, 0.07, 0.66], 0.6, 0.2],
          [[0, -0.3, 0.56], 0.58, 0.18],
          [[0, 0.16, 0.8], 0.62, 0.18],
        ],
      )
      break
    case 'llorona':
      rama([0, 0, 0], [0, 0, 0.62], 0.11, 0.06)
      copa(
        () => masa([0, 0, 0.7], 0.95, 0.27, color, { caida: 0.55, ruido: 0.4, semilla: 12 }),
        [
          [[0, 0.1, 0.82], 0.65, 0.16],
          [[-0.55, 0, 0.62], 0.45, 0.19],
          [[0.55, 0.05, 0.6], 0.45, 0.19],
          [[0, -0.35, 0.6], 0.48, 0.2],
        ],
        { caida: 0.7 },
      )
      break
    case 'florida':
      horquilla(0.68)
      copa(
        () => masa([0, 0, 0.77], 1, 0.2, color, { abajo: 0.7, semilla: 21 }),
        [
          [[-0.48, 0, 0.75], 0.54, 0.15],
          [[0.48, 0.08, 0.72], 0.54, 0.15],
          [[0, -0.28, 0.78], 0.52, 0.15],
          [[0.03, 0.28, 0.84], 0.52, 0.14],
        ],
      )
      break
    case 'alta':
      rama([0, 0, 0], [0, 0, 0.5], 0.09, 0.06)
      copa(
        () => masa([0, 0, 0.66], 0.95, 0.32, color, { ruido: 0.25, semilla: 15 }),
        [
          [[-0.35, 0, 0.52], 0.6, 0.17],
          [[0.38, 0.1, 0.57], 0.6, 0.18],
          [[0, -0.2, 0.7], 0.64, 0.19],
          [[0.05, 0.12, 0.84], 0.52, 0.15],
        ],
      )
      break
    case 'columnas':
      for (const [x, y, h] of [
        [0, 0, 0.97],
        [0.62, 0.15, 0.66],
        [-0.55, -0.2, 0.8],
      ] as const) {
        rama([x, y, 0], [x, y, h], 0.3, 0.26, color, 6)
        masa([x, y, h], 0.26, 0.03, color, { ruido: 0 })
      }
      break
    case 'garambullo':
      rama([0, 0, 0], [0, 0, 0.35], 0.18, 0.16, color, 6)
      for (const [x, y, h] of [
        [0, 0, 0.98],
        [0.55, 0.1, 0.82],
        [-0.55, -0.1, 0.88],
        [0.1, 0.55, 0.72],
        [-0.15, -0.55, 0.76],
      ] as const) {
        rama([x * 0.2, y * 0.2, 0.3], [x * 0.85, y * 0.85, 0.52], 0.13, 0.12, color)
        rama([x * 0.85, y * 0.85, 0.52], [x, y, h], 0.12, 0.09, color)
      }
      break
    case 'pencas':
      // Pencas ovaladas y planas, encadenadas y cada una mirando a un lado: x, y, z, ancho, alto y giro.
      for (const [x, y, z, rx, rz, giro] of [
        [0, 0, 0.22, 0.42, 0.24, 0.2],
        [-0.45, 0.05, 0.52, 0.36, 0.21, -0.5],
        [0.42, -0.05, 0.55, 0.38, 0.22, 0.7],
        [-0.62, 0.15, 0.8, 0.27, 0.17, 0.4],
        [0.3, 0.1, 0.82, 0.29, 0.18, -0.3],
        [0.72, -0.2, 0.74, 0.25, 0.15, 1.3],
      ] as const)
        masa([x, y, z], rx, rz, color, { ruido: 0.1, grueso: 0.28, giro, semilla: x * 9 + 5 })
      break
    case 'barril':
      masa([0, 0, 0.42], 1, 0.46, color, { abajo: 0.9, ruido: 0.1 })
      masa([0, 0, 0.9], 0.3, 0.09, flor ?? color, { ruido: 0.2 })
      break
    case 'roseta':
    case 'yuca': {
      const pie = forma === 'yuca' ? 0.62 : 0
      if (pie) rama([0, 0, 0], [0, 0, pie], 0.22, 0.18)
      for (let k = 0; k < 11; k++) {
        const u = k * 2.4
        const sube = (k % 3) / 2
        pua(
          [0, 0, pie],
          [
            Math.cos(u) * (1 - 0.55 * sube),
            Math.sin(u) * (1 - 0.55 * sube),
            pie + (1 - pie) * (0.45 + 0.55 * sube),
          ],
          0.16,
          color,
        )
      }
      break
    }
    case 'mata':
      // De cerca, tres manojos desiguales: una sola bola baja parecía una piedra.
      copa(
        () => masa([0, 0, 0.45], 1, 0.52, color, { abajo: 0.85, ruido: 0.35, semilla: 7 }),
        [
          [[-0.38, -0.1, 0.38], 0.62, 0.38],
          [[0.42, -0.05, 0.34], 0.55, 0.34],
          [[0.02, 0.32, 0.55], 0.6, 0.4],
        ],
        { abajo: 0.85 },
      )
      // Con flor: manchas de color sobre el follaje, como la bugambilia, no la mata entera.
      for (let k = 5; flor && k--; )
        masa(
          [(Math.cos(k * 2.4) * k) / 7, (Math.sin(k * 2.4) * k) / 7, 0.9 - k / 28],
          0.28,
          0.11,
          flor,
        )
      break
    case 'varas':
      for (let k = 0; k < 7; k++) {
        const u = k * 2.4
        const fin: V3 = [Math.cos(u) * 0.85, Math.sin(u) * 0.85, 0.72 + 0.04 * (k % 5)]
        rama([0, 0, 0], fin, 0.07, 0.04, color, 3)
        pua(fin, [fin[0] * 1.08, fin[1] * 1.08, fin[2] + 0.13], 0.09, flor ?? color)
      }
      break
  }
  return new Float32Array(datos)
}
