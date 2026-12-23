import type { Especie, SitioDePlanta } from './flora.ts'
import { PISO } from './medidas.ts'

/**
 * Modelos de casa de Dos Aguas, de ala de departamentos de Altana, de las casas y la casa club de Los Robles y del módulo de Condominio Sabbia, generados en código (no hay malla que
 * descargar): tres tipologías vistas en fotos de Dos Aguas, de una sola planta alta, con jardín y un borde de
 * azotea con sombra, y dos alas de tres niveles con corredores de Altana. Cada modelo
 * mira a -y, tiene el origen en el centro de su borde delantero y ocupa de 0 a `ancho` en x. Función pura:
 * la usa la capa y el generador de datos (que solo lee el ancho de cada módulo).
 *
 * Por vértice, 18 flotantes: posición, normal, color, material, uv, tamaño de la cara y, en las azoteas,
 * los límites del plano para la sombra del parapeto. El material elige el patrón del shader (casasLayer.ts).
 */
export const FLOATS_POR_VERTICE = 19

export const Material = {
  liso: 0,
  piedra: 1,
  vidrio: 2,
  madera: 3,
  pasto: 4,
  adoquin: 5,
  barandal: 6,
  persiana: 7,
  pergola: 8,
  azotea: 9,
} as const

export interface ModeloCasa {
  /** Ancho del módulo en metros. */
  ancho: number
  datos: Float32Array
  /** Vértices del volumen esencial (muros, azoteas, parapetos), que van primero; el detalle va después. */
  esenciales: number
  /** Las plantas del modelo, en sus coordenadas. Las junta el build y las dibuja la capa de árboles. */
  flora: SitioDePlanta[]
}

type V3 = readonly [number, number, number]

// Cada modelo se dibuja con sus cotas de diseño y `fin` las lleva a múltiplos de `PISO`.
export { PISO }

/** Lleva la cota `z` de diseño a la escala de pisos: entre dos plantas se estira, por encima de la última solo se desplaza. */
function aPisos(z: number, plantas: readonly number[]): number {
  let i = 0
  while (i < plantas.length - 2 && z > (plantas[i + 1] as number)) i++
  const [z0, z1] = [plantas[i] as number, plantas[i + 1] as number]
  return (i + Math.min(1, (z - z0) / (z1 - z0))) * PISO + Math.max(0, z - z1)
}

const hx = (s: string): V3 =>
  [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16) / 255) as unknown as V3

const BLANCO = '#f0eee8'
const VIDRIO = '#9aa9b8'
const PASTO = '#7fae4d'
const CONCRETO = '#cfcac0'

interface OpcionesCaja {
  material?: number
  azotea?: boolean
  colorAzotea?: string
  borde?: boolean
  colorBorde?: string
  /** Pieza de detalle (pérgola, persianas, balcón): se omite con el nivel de detalle bajo. */
  detalle?: boolean
}

/** Separación, en metros, a la que dos caras que miran igual todavía pelean por dibujarse. */
const MISMO_PLANO = 0.03
const TOPE_DE_NIVEL = 7

/**
 * Caras que miran igual, casi en el mismo plano y encimadas se turnan al mover la cámara. A cada una se le escribe un
 * nivel en el último dato de sus vértices: gana la de más afuera y, en el mismo plano, la emitida después. El
 * sombreador le adelanta la profundidad según ese nivel.
 */
function nivelar(d: Float32Array): void {
  const paso = 6 * FLOATS_POR_VERTICE
  const grupos = new Map<string, { i: number; e: number; caja: number[]; nivel: number }[]>()
  for (let i = 0; i < d.length; i += paso) {
    const [nx, ny, nz] = [d[i + 3] as number, d[i + 4] as number, d[i + 5] as number]
    // Ejes dentro del plano: u horizontal y w = n x u.
    const h = Math.hypot(nx, ny)
    const [ux, uy] = h < 1e-3 ? [1, 0] : [-ny / h, nx / h]
    const [wx, wy, wz] = [-nz * uy, nz * ux, nx * uy - ny * ux]
    const caja = [Infinity, -Infinity, Infinity, -Infinity]
    let e = 0
    for (let k = i; k < i + paso; k += FLOATS_POR_VERTICE) {
      const [x, y, z] = [d[k] as number, d[k + 1] as number, d[k + 2] as number]
      const [a, b] = [x * ux + y * uy, x * wx + y * wy + z * wz]
      caja[0] = Math.min(caja[0] as number, a)
      caja[1] = Math.max(caja[1] as number, a)
      caja[2] = Math.min(caja[2] as number, b)
      caja[3] = Math.max(caja[3] as number, b)
      e = x * nx + y * ny + z * nz
    }
    const clave = `${Math.round(nx * 100)},${Math.round(ny * 100)},${Math.round(nz * 100)}`
    const grupo = grupos.get(clave) ?? []
    grupo.push({ i, e: Math.round(e * 1000) / 1000, caja, nivel: 0 })
    grupos.set(clave, grupo)
  }
  // El vidrio, el barandal y la azotea pintan según su propio tamaño: dos del mismo color tampoco coinciden.
  const igual = (a: number, b: number): boolean =>
    [6, 7, 8, 9].every((k) => d[a + k] === d[b + k]) &&
    !([Material.vidrio, Material.barandal, Material.azotea] as number[]).includes(
      d[a + 9] as number,
    )
  for (const grupo of grupos.values()) {
    grupo.sort((a, b) => a.e - b.e || a.i - b.i)
    grupo.forEach((cara, j) => {
      for (let k = j - 1; k >= 0; k--) {
        const otra = grupo[k] as typeof cara
        if (cara.e - otra.e > MISMO_PLANO) break
        if (otra.nivel < cara.nivel || igual(cara.i, otra.i)) continue
        const [a, b] = [cara.caja, otra.caja] as [number[], number[]]
        const ancho =
          Math.min(a[1] as number, b[1] as number) - Math.max(a[0] as number, b[0] as number)
        const alto =
          Math.min(a[3] as number, b[3] as number) - Math.max(a[2] as number, b[2] as number)
        if (ancho > 0.03 && alto > 0.03) cara.nivel = Math.min(TOPE_DE_NIVEL, otra.nivel + 1)
      }
      for (let v = 0; v < 6; v++) d[cara.i + v * FLOATS_POR_VERTICE + 18] = cara.nivel
    })
  }
}

class Malla {
  /** Volumen esencial y detalle van en listas separadas: el detalle se pega al final, así dibujar solo el prefijo omite jardín, ventanas y adornos. */
  private readonly esencial: number[] = []
  private readonly adorno: number[] = []
  private readonly flora: SitioDePlanta[] = []
  /** Lista a la que va lo que se emita: cada pieza elige la suya al empezar. */
  private f = this.esencial

  private v(
    p: V3,
    n: V3,
    c: V3,
    m: number,
    uv: readonly [number, number],
    tam: readonly [number, number],
    rb: readonly number[] = [0, 0, 0, 0],
  ): void {
    this.f.push(...p, ...n, ...c, m, ...uv, ...tam, ...rb, 0)
  }

  private cara(
    P: readonly V3[],
    n: V3,
    c: V3,
    m: number,
    tam: readonly [number, number],
    rb?: readonly number[],
  ): void {
    const uv = [
      [0, 0],
      [tam[0], 0],
      [tam[0], tam[1]],
      [0, tam[1]],
    ] as const
    for (const i of [0, 1, 2, 0, 2, 3] as const) this.v(P[i] as V3, n, c, m, uv[i], tam, rb)
  }

  caja(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: string,
    o: OpcionesCaja = {},
  ): void {
    this.f = o.detalle ? this.adorno : this.esencial
    const c = hx(color)
    const m = o.material ?? 0
    this.cara(
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      [0, -1, 0],
      c,
      m,
      [x1 - x0, z1 - z0],
    )
    this.cara(
      [
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y1, z1],
        [x1, y1, z1],
      ],
      [0, 1, 0],
      c,
      m,
      [x1 - x0, z1 - z0],
    )
    this.cara(
      [
        [x0, y1, z0],
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
      ],
      [-1, 0, 0],
      c,
      m,
      [y1 - y0, z1 - z0],
    )
    this.cara(
      [
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x1, y0, z1],
      ],
      [1, 0, 0],
      c,
      m,
      [y1 - y0, z1 - z0],
    )
    this.cara(
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      [0, 0, 1],
      o.azotea ? hx(o.colorAzotea ?? '#cbc7bf') : c,
      o.azotea ? Material.azotea : m,
      [x1 - x0, y1 - y0],
      o.azotea ? [x0 + 0.2, y0 + 0.2, x1 - 0.2, y1 - 0.2] : undefined,
    )
    if (o.borde) this.borde(x0, y0, z1, x1, y1, o.colorBorde ?? color)
  }

  /** Cuadrilátero de detalle (ventanal, marco) con su normal, en cualquier dirección. */
  plano(P: readonly V3[], n: V3, color: string, m: number, tam: readonly [number, number]): void {
    this.f = this.adorno
    this.cara(P, n, hx(color), m, tam)
  }

  /** Muros de un polígono en sentido antihorario (los de un patio, al revés), de `z0` a `z1`. */
  muros(P: readonly (readonly [number, number])[], z0: number, z1: number, color: string): void {
    this.f = this.esencial
    const c = hx(color)
    P.forEach(([x0, y0], i) => {
      const [x1, y1] = P[(i + 1) % P.length] as readonly [number, number]
      const l = Math.hypot(x1 - x0, y1 - y0)
      this.cara(
        [
          [x0, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y0, z1],
        ],
        [(y1 - y0) / l, -(x1 - x0) / l, 0],
        c,
        0,
        [l, z1 - z0],
      )
    })
  }

  /** Muros de un polígono convexo en sentido antihorario, de `z0` a `z1`, y su azotea plana. */
  prisma(
    P: readonly (readonly [number, number])[],
    z0: number,
    z1: number,
    color: string,
    techo = color,
  ): void {
    this.muros(P, z0, z1, color)
    this.tejado(P, z1, z1, techo)
  }

  /**
   * Un muro de silueta `P` (pares [x, alto], con x creciente) entre `y0` y `y1`, que se adelgaza `talud` por cara hacia
   * arriba.
   */
  perfil(
    P: readonly (readonly [number, number])[],
    y0: number,
    y1: number,
    talud: number,
    color: string,
  ): void {
    this.f = this.esencial
    const c = hx(color)
    const [f, t] = [y0 + talud, y1 - talud]
    const [primero, ultimo] = [P[0] as [number, number], P[P.length - 1] as [number, number]]
    P.slice(1).forEach(([x1, h1], i) => {
      const [x0, h0] = P[i] as [number, number]
      const dx = x1 - x0
      const lf = Math.hypot(h0, talud)
      this.cara(
        [
          [x0, y0, 0],
          [x1, y0, 0],
          [x1, f, h1],
          [x0, f, h0],
        ],
        [0, -h0 / lf, talud / lf],
        c,
        0,
        [dx, h0],
      )
      this.cara(
        [
          [x1, y1, 0],
          [x0, y1, 0],
          [x0, t, h0],
          [x1, t, h1],
        ],
        [0, h0 / lf, talud / lf],
        c,
        0,
        [dx, h0],
      )
      const lt = Math.hypot(h1 - h0, dx)
      this.cara(
        [
          [x0, f, h0],
          [x1, f, h1],
          [x1, t, h1],
          [x0, t, h0],
        ],
        [(h0 - h1) / lt, 0, dx / lt],
        c,
        0,
        [dx, t - f],
      )
    })
    const [xa, ha] = primero
    const [xb, hb] = ultimo
    this.cara(
      [
        [xa, y1, 0],
        [xa, y0, 0],
        [xa, f, ha],
        [xa, t, ha],
      ],
      [-1, 0, 0],
      c,
      0,
      [y1 - y0, ha],
    )
    this.cara(
      [
        [xb, y0, 0],
        [xb, y1, 0],
        [xb, t, hb],
        [xb, f, hb],
      ],
      [1, 0, 0],
      c,
      0,
      [y1 - y0, hb],
    )
  }

  /** Un paño pegado al muro que va de `p` a `q`, entre `t0` y `t1` metros desde `p` y a `fuera` metros de él. */
  pano(
    p: readonly [number, number],
    q: readonly [number, number],
    t: readonly [number, number],
    z: readonly [number, number],
    color: string,
    fuera: number,
    m = 0,
  ): void {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    const u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l] as const
    const en = (d: number, h: number): V3 => [
      p[0] + u[0] * d + u[1] * fuera,
      p[1] + u[1] * d - u[0] * fuera,
      h,
    ]
    this.plano(
      [en(t[0], z[0]), en(t[1], z[0]), en(t[1], z[1]), en(t[0], z[1])],
      [u[1], -u[0], 0],
      color,
      m,
      [t[1] - t[0], z[1] - z[0]],
    )
  }

  /** Tejado a cuatro aguas sobre un polígono convexo: un vértice sobre su centro, a la altura `cima`. */
  tejado(P: readonly (readonly [number, number])[], z: number, cima: number, color: string): void {
    this.f = this.esencial
    const [cx, cy] = [
      P.reduce((a, [x]) => a + x, 0) / P.length,
      P.reduce((a, [, y]) => a + y, 0) / P.length,
    ]
    const cumbre: V3 = [cx, cy, cima]
    P.forEach(([x0, y0], i) => {
      const [x1, y1] = P[(i + 1) % P.length] as readonly [number, number]
      const a: V3 = [x0, y0, z]
      const b: V3 = [x1, y1, z]
      const u = [b[0] - a[0], b[1] - a[1], 0]
      const w = [cumbre[0] - a[0], cumbre[1] - a[1], cumbre[2] - a[2]]
      const n = [
        (u[1] as number) * (w[2] as number),
        -(u[0] as number) * (w[2] as number),
        (u[0] as number) * (w[1] as number) - (u[1] as number) * (w[0] as number),
      ]
      const l = Math.hypot(n[0] as number, n[1] as number, n[2] as number)
      this.cara([a, b, cumbre, cumbre], n.map((k) => k / l) as unknown as V3, hx(color), 0, [
        Math.hypot(u[0] as number, u[1] as number),
        Math.hypot(w[0] as number, w[1] as number, w[2] as number),
      ])
    })
  }

  /** Tejado con cumbrera sobre un rectángulo, a cuatro aguas o a dos (`dosAguas`): la cumbrera va a lo largo de x, a `cima`. */
  techoLargo(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    cima: number,
    color: string,
    dosAguas = false,
  ): void {
    this.f = this.esencial
    const [yc, w] = [(y0 + y1) / 2, (y1 - y0) / 2]
    // A dos aguas la cumbrera llega a los dos extremos y los remates son frontones verticales.
    const e = dosAguas ? 0 : w
    const [r0, r1]: [V3, V3] = [
      [x0 + e, yc, cima],
      [x1 - e, yc, cima],
    ]
    const h = cima - z
    const l = x1 - x0
    const c = hx(color)
    const k = Math.hypot(h, w)
    // Dos faldones largos y dos medias aguas, con la normal de cada plano.
    this.cara([[x0, y0, z], [x1, y0, z], r1, r0], [0, -h / k, w / k], c, 0, [l, k])
    this.cara([[x1, y1, z], [x0, y1, z], r0, r1], [0, h / k, w / k], c, 0, [l, k])
    this.cara(
      [[x0, y1, z], [x0, y0, z], r0, r0],
      dosAguas ? [-1, 0, 0] : [-h / k, 0, w / k],
      c,
      0,
      [2 * w, dosAguas ? h : k],
    )
    this.cara([[x1, y0, z], [x1, y1, z], r1, r1], dosAguas ? [1, 0, 0] : [h / k, 0, w / k], c, 0, [
      2 * w,
      dosAguas ? h : k,
    ])
  }

  /** Cierra la malla: el volumen esencial primero y luego el detalle. */
  /** `plantas`: cotas de diseño de cada piso (0, techo del primero, ...), para dejarlos todos de `PISO`. */
  fin(ancho: number, plantas?: readonly number[]): ModeloCasa {
    if (plantas)
      for (const a of [this.esencial, this.adorno])
        for (let i = 2; i < a.length; i += FLOATS_POR_VERTICE)
          a[i] = aPisos(a[i] as number, plantas)
    const datos = new Float32Array([...this.esencial, ...this.adorno])
    nivelar(datos)
    return {
      ancho,
      datos,
      esenciales: this.esencial.length / FLOATS_POR_VERTICE,
      flora: plantas
        ? this.flora.map((s) => (s.base ? { ...s, base: aPisos(s.base, plantas) } : s))
        : this.flora,
    }
  }

  /** Parapeto de 20 cm de grosor y 40 de alto: paredes por fuera y por dentro y la corona, sin caras escondidas. */
  private borde(x0: number, y0: number, z: number, x1: number, y1: number, color: string): void {
    const t = 0.2
    const r = 0.4
    const c = hx(color)
    const lado = (P: V3[], n: V3, tam: readonly [number, number]): void =>
      this.cara(P, n, c, 0, tam)
    for (const [y, n, dentro] of [
      [y0, -1, false],
      [y1, 1, false],
      [y0 + t, 1, true],
      [y1 - t, -1, true],
    ] as const) {
      const [xa, xb] = dentro ? [x0 + t, x1 - t] : [x0, x1]
      lado(
        [
          [xa, y, z],
          [xb, y, z],
          [xb, y, z + r],
          [xa, y, z + r],
        ],
        [0, n, 0] as unknown as V3,
        [xb - xa, r],
      )
    }
    for (const [x, n, dentro] of [
      [x0, -1, false],
      [x1, 1, false],
      [x0 + t, 1, true],
      [x1 - t, -1, true],
    ] as const) {
      const [ya, yb] = dentro ? [y0 + t, y1 - t] : [y0, y1]
      lado(
        [
          [x, yb, z],
          [x, ya, z],
          [x, ya, z + r],
          [x, yb, z + r],
        ],
        [n, 0, 0] as unknown as V3,
        [yb - ya, r],
      )
    }
    const corona = (xa: number, ya: number, xb: number, yb: number): void =>
      lado(
        [
          [xa, ya, z + r],
          [xb, ya, z + r],
          [xb, yb, z + r],
          [xa, yb, z + r],
        ],
        [0, 0, 1],
        [xb - xa, yb - ya],
      )
    corona(x0, y0, x1, y0 + t)
    corona(x0, y1 - t, x1, y1)
    corona(x0, y0 + t, x0 + t, y1 - t)
    corona(x1 - t, y0 + t, x1, y1 - t)
  }

  /** Plano en la fachada (mira a -y) ligeramente adelantado: puerta, ventana, cochera. */
  frente(x0: number, x1: number, z0: number, z1: number, y: number, color: string, m = 0): void {
    this.f = this.adorno
    this.cara(
      [
        [x0, y - 0.02, z0],
        [x1, y - 0.02, z0],
        [x1, y - 0.02, z1],
        [x0, y - 0.02, z1],
      ],
      [0, -1, 0],
      hx(color),
      m,
      [x1 - x0, z1 - z0],
    )
  }

  /** Plano en la fachada de atrás (mira a +y) ligeramente adelantado: ventanas del muro posterior. */
  atras(x0: number, x1: number, z0: number, z1: number, y: number, color: string, m = 0): void {
    this.f = this.adorno
    this.cara(
      [
        [x1, y + 0.02, z0],
        [x0, y + 0.02, z0],
        [x0, y + 0.02, z1],
        [x1, y + 0.02, z1],
      ],
      [0, 1, 0],
      hx(color),
      m,
      [x1 - x0, z1 - z0],
    )
  }

  /** Plano en un costado (mira a -x si `lado` es -1, a +x si es 1) ligeramente adelantado: ventanales y barandales de los costados. */
  costado(
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    x: number,
    lado: -1 | 1,
    color: string,
    m = 0,
  ): void {
    this.f = this.adorno
    const [a, b] = lado < 0 ? [y1, y0] : [y0, y1]
    this.cara(
      [
        [x + lado * 0.02, a, z0],
        [x + lado * 0.02, b, z0],
        [x + lado * 0.02, b, z1],
        [x + lado * 0.02, a, z1],
      ],
      [lado, 0, 0],
      hx(color),
      m,
      [y1 - y0, z1 - z0],
    )
  }

  /** Plano horizontal: césped, adoquín. */
  suelo(x0: number, y0: number, x1: number, y1: number, z: number, color: string, m = 0): void {
    this.f = this.adorno
    this.cara(
      [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ],
      [0, 0, 1],
      hx(color),
      m,
      [x1 - x0, y1 - y0],
    )
  }

  /**
   * Sector de anillo vertical (banca curva, brocal): paredes por fuera y por dentro, corona y las dos testas.
   * Los ángulos van en radianes, contra reloj desde +x; un giro completo no lleva testas.
   */
  sector(
    cx: number,
    cy: number,
    r0: number,
    r1: number,
    z0: number,
    z1: number,
    a0: number,
    a1: number,
    color: string,
    pasos: number,
  ): void {
    this.f = this.esencial
    const c = hx(color)
    const completo = a1 - a0 >= Math.PI * 2 - 1e-6
    const pt = (r: number, a: number, z: number): V3 => [
      cx + r * Math.cos(a),
      cy + r * Math.sin(a),
      z,
    ]
    const tam = (r: number, da: number): [number, number] => [r * da, z1 - z0]
    for (let i = 0; i < pasos; i++) {
      const a = a0 + ((a1 - a0) * i) / pasos
      const b = a0 + ((a1 - a0) * (i + 1)) / pasos
      const m = (a + b) / 2
      const da = b - a
      this.cara(
        [pt(r1, a, z0), pt(r1, b, z0), pt(r1, b, z1), pt(r1, a, z1)],
        [Math.cos(m), Math.sin(m), 0],
        c,
        0,
        tam(r1, da),
      )
      if (r0 > 0)
        this.cara(
          [pt(r0, b, z0), pt(r0, a, z0), pt(r0, a, z1), pt(r0, b, z1)],
          [-Math.cos(m), -Math.sin(m), 0],
          c,
          0,
          tam(r0, da),
        )
      this.cara([pt(r1, a, z1), pt(r1, b, z1), pt(r0, b, z1), pt(r0, a, z1)], [0, 0, 1], c, 0, [
        r1 * da,
        r1 - r0,
      ])
    }
    if (completo) return
    this.cara(
      [pt(r0, a0, z0), pt(r1, a0, z0), pt(r1, a0, z1), pt(r0, a0, z1)],
      [Math.sin(a0), -Math.cos(a0), 0],
      c,
      0,
      [r1 - r0, z1 - z0],
    )
    this.cara(
      [pt(r1, a1, z0), pt(r0, a1, z0), pt(r0, a1, z1), pt(r1, a1, z1)],
      [-Math.sin(a1), Math.cos(a1), 0],
      c,
      0,
      [r1 - r0, z1 - z0],
    )
  }

  /** Una planta: no se dibuja aquí, se declara su sitio y la pinta la capa de árboles como las demás del mapa. */
  planta(x: number, y: number, especie: Especie, radio?: number, base?: number): void {
    this.flora.push({ x, y, especie, ...(radio && { radio }), ...(base && { base }) })
  }
}

/**
 * Fondo del jardín delantero de cada condominio, en metros del modelo (la disposición lo escala a lo hondo). Acaba
 * antes de la banqueta: del frente de la casa a la orilla hay 3,9 m en Dosaguas, 2,9 en Zuri y 2,4 en Los Robles.
 */
export const JARDIN_DOSAGUAS = 3
export const JARDIN_ZURI = 2.4
export const JARDIN_ROBLES = 2.4

/** Jardín delantero: césped, camino de adoquín (o cochera) y dos arbustos. */
function jardin(g: Malla, ancho: number, cochera: boolean, fondo: number): void {
  g.suelo(0, -fondo, ancho, 0, 0.03, PASTO, Material.pasto)
  const tiras = cochera ? [3.4, 4.6] : [0.8, 2.3, 3.8, 5.3].filter((x) => x + 0.6 <= ancho)
  for (const x of tiras) g.suelo(x, -fondo, x + 0.6, 0, 0.05, CONCRETO, Material.adoquin)
  if (cochera) g.suelo(0, -fondo, 2.9, 1.6, 0.05, CONCRETO, Material.adoquin)
  g.planta(ancho - 1.2, -Math.min(2.6, fondo - 0.8), 'huizache')
  g.planta(0.5, -Math.min(3.2, fondo - 0.6), 'tronadora', 0.45)
}

/** A: hilera bicolor con torre de piedra. */
function modeloA(): ModeloCasa {
  const g = new Malla()
  const PIEDRA = '#b8aa91'
  g.caja(0, 0, 0, 6, 10, 2.9, BLANCO, { azotea: true })
  g.frente(3.7, 6, 0, 2.9, 0, '#7c766f')
  g.frente(4.6, 5.5, 0, 2.2, -0.02, '#35363a')
  g.frente(2.1, 3.2, 0.9, 2.0, 0, VIDRIO, Material.vidrio)
  g.caja(0, 0, 2.9, 3.5, 10, 5.8, BLANCO, { azotea: true, borde: true })
  g.caja(3.5, 0.35, 2.9, 6, 10, 5.8, '#716b66', { azotea: true, borde: true })
  g.caja(0, -0.45, 0, 1.7, 1.0, 6.7, PIEDRA, { material: Material.piedra })
  g.frente(2.0, 3.1, 3.4, 4.7, 0, VIDRIO, Material.vidrio)
  g.frente(4.3, 5.3, 3.3, 4.9, 0.35, VIDRIO, Material.vidrio)
  g.caja(4.0, -0.25, 2.85, 5.4, 0.35, 3.0, '#35363a', { detalle: true })
  g.frente(4.0, 5.4, 3.0, 3.95, -0.25, '#1f1f22', Material.barandal)
  g.caja(2.4, 5.5, 5.8, 4.4, 8.0, 7.6, BLANCO, { azotea: true })
  jardin(g, 6, false, JARDIN_DOSAGUAS)
  return g.fin(6, [0, 2.9, 5.8])
}

/** B: voladizo de piedra con pérgola. */
function modeloB(): ModeloCasa {
  const g = new Malla()
  g.caja(3.4, 0, 0, 6.4, 10, 6.2, BLANCO, { azotea: true, borde: true })
  g.caja(0, 1.0, 0, 3.4, 10, 2.9, BLANCO, { azotea: true })
  g.caja(0.2, -0.8, 2.9, 3.4, 8.5, 6.0, '#aaa49c', {
    material: Material.piedra,
    azotea: true,
    borde: true,
    colorBorde: BLANCO,
  })
  g.frente(1.2, 2.2, 0, 2.3, 1.0, '#8a5a3a', Material.madera)
  g.frente(2.5, 3.2, 1.0, 2.0, 1.0, VIDRIO, Material.vidrio)
  g.caja(4.4, -0.55, 0, 6.0, 0, 2.5, '#5d5f61', { material: Material.persiana, detalle: true })
  g.frente(4.3, 5.5, 3.8, 5.0, 0, VIDRIO, Material.vidrio)
  for (const [px, py] of [
    [0.5, -0.6],
    [3.0, -0.6],
    [0.5, 3.0],
    [3.0, 3.0],
  ] as const) {
    g.caja(px, py, 6.0, px + 0.12, py + 0.12, 7.9, '#2f3033', { detalle: true })
  }
  g.caja(0.35, -0.75, 7.9, 3.15, 3.15, 8.05, '#2f3033', {
    material: Material.pergola,
    detalle: true,
  })
  jardin(g, 6.4, false, JARDIN_DOSAGUAS)
  return g.fin(6.4, [0, 2.9, 6.0])
}

/** C: columna de piedra y ventanal. */
function modeloC(): ModeloCasa {
  const g = new Malla()
  g.caja(2.9, 0, 0, 6.2, 10, 2.9, BLANCO, { azotea: true })
  g.caja(0, 1.6, 0, 2.9, 10, 2.9, BLANCO, { azotea: true })
  g.caja(0, 0, 2.9, 6.2, 10, 6.0, BLANCO, { azotea: true, borde: true })
  g.caja(3.05, -0.35, 0, 3.55, 0.15, 7.3, '#5b4f45', { material: Material.piedra })
  g.frente(1.0, 2.0, 0, 2.3, 1.6, '#2b2b2e')
  g.frente(0.5, 1.7, 3.7, 5.0, 0, '#a97c50', Material.madera)
  g.frente(1.9, 3.0, 3.7, 5.0, 0, '#d9dde0', Material.vidrio)
  g.frente(3.9, 6.0, 3.9, 4.5, 0, VIDRIO, Material.vidrio)
  g.frente(3.9, 6.0, 4.8, 5.4, 0, VIDRIO, Material.vidrio)
  g.frente(4.0, 5.9, 1.0, 1.55, 0, VIDRIO, Material.vidrio)
  g.frente(4.0, 5.9, 1.8, 2.35, 0, VIDRIO, Material.vidrio)
  jardin(g, 6.2, true, JARDIN_DOSAGUAS)
  return g.fin(6.2, [0, 2.9, 6.0])
}

/** Un nivel de las alas de Altana, en metros, y el largo y fondo del ala. */
const NIVEL = 3.1
const LARGO = 16
const FONDO = 9
/** Fondo del ala, en metros: la disposición lo usa para escalar a lo hondo. */
export const FONDO_DE_ALA = FONDO

/** Fondo y largo del edificio de amenidades de Altana, en metros. */
export const FONDO_DE_AMENIDADES = 9
const LARGO_AMENIDADES = 11

/**
 * Edificio de amenidades de Altana (mira a -y, hacia la alberca y la cancha de pádel): gimnasio y recepción en una
 * caja de muro gris oscuro con parapeto, a la altura de las vigas de la pérgola que le queda al lado (x < 0). Lleva
 * el espejo grande de la fachada, la puerta con su marquesina, ventanas de marco negro y un cuarto en la azotea.
 * Sale de las fotos del propietario.
 */
function modeloAmenidades(): ModeloCasa {
  const g = new Malla()
  const MURO = '#43464d'
  const MARCO = '#1f2024'
  const H = 3.6
  g.caja(0, 0, 0, LARGO_AMENIDADES, FONDO_DE_AMENIDADES, H, MURO, {
    azotea: true,
    borde: true,
    colorBorde: '#2c2e33',
  })
  // Cuarto de azotea y tinaco.
  g.caja(6.5, 5.5, H, 10, 8.5, H + 1.2, '#2c2e33', { detalle: true })
  g.caja(1.2, 6, H, 2.4, 7.2, H + 1.0, '#ebebea', { detalle: true })
  // Fachada: espejo grande (marco y luna), puerta de marco negro con ventana alta y dos ventanas de gimnasio.
  g.frente(1.2, 6.0, 0.3, 3.0, 0, MARCO)
  g.frente(1.4, 5.8, 0.45, 2.85, 0, VIDRIO, Material.vidrio)
  g.frente(7.0, 8.4, 0.05, 2.4, 0, MARCO)
  g.frente(7.2, 8.2, 0.9, 2.2, 0, VIDRIO, Material.vidrio)
  g.frente(9.1, 10.3, 1.0, 2.5, 0, MARCO)
  g.frente(9.25, 10.15, 1.15, 2.35, 0, VIDRIO, Material.vidrio)
  // Marquesina negra sobre la puerta.
  g.caja(6.6, -1.4, 2.6, 8.8, 0, 2.8, MARCO, { detalle: true })
  // Muro posterior: tres ventanas.
  for (const x of [1.5, 4.8, 8.1])
    g.atras(x, x + 1.4, 1.0, 2.5, FONDO_DE_AMENIDADES, VIDRIO, Material.vidrio)
  g.planta(0.4, -0.7, 'tronadora', 0.5)
  g.planta(10.4, -0.7, 'dalea', 0.45)
  return g.fin(LARGO_AMENIDADES, [0, H])
}

/**
 * Ala de departamentos de Altana (mira a -y, hacia el andador): tres niveles, torres en los extremos con ventanas
 * en cajón y corredores abiertos con barandal entre ellas. `claro` pinta la versión blanca (tipo B).
 */
function modeloAla(claro: boolean): ModeloCasa {
  const g = new Malla()
  const MURO = claro ? '#f3f1ea' : '#dcc4a0'
  const TORRE = claro ? '#e4e1d8' : '#c7a47a'
  const LOSA = claro ? '#d9d6cd' : '#ede4d3'
  const OSCURO = '#3a3d44'
  const H = 3 * NIVEL
  // Torres de los extremos: sobresalen 40 cm hacia el andador y 40 sobre la azotea.
  for (const x0 of [0, LARGO - 2.6]) {
    g.caja(x0, -0.4, 0, x0 + 2.6, FONDO, H + 0.4, TORRE, {
      azotea: true,
      borde: true,
      colorBorde: LOSA,
    })
  }
  // Cuerpo de entre torres: planta baja cerrada y, arriba, el muro retranqueado 1,8 m para dejar el corredor.
  g.caja(2.6, 0, 0, LARGO - 2.6, FONDO, NIVEL, MURO)
  g.caja(2.6, 1.8, NIVEL, LARGO - 2.6, FONDO, H, MURO, {
    azotea: true,
    borde: true,
    colorBorde: LOSA,
  })
  g.caja(2.6, 0, H - 0.4, LARGO - 2.6, 1.8, H, LOSA)
  for (const z of [NIVEL - 0.1, 2 * NIVEL - 0.1]) g.caja(2.6, 0, z, LARGO - 2.6, 1.8, z + 0.2, LOSA)
  // Detalle de la fachada al andador: barandales de los corredores, puertas, ventanas y la escalera.
  for (const z of [NIVEL + 0.1, 2 * NIVEL + 0.1])
    g.frente(2.6, LARGO - 2.6, z, z + 1.0, 0, '#26272a', Material.barandal)
  g.frente(3.3, 4.4, 0.1, 2.2, 0, OSCURO)
  g.frente(11.6, 12.7, 0.1, 2.2, 0, OSCURO)
  for (const x of [5.2, 7.0, 8.8, 10.4]) g.frente(x, x + 1.2, 0.9, 2.1, 0, VIDRIO, Material.vidrio)
  for (const z of [NIVEL, 2 * NIVEL]) {
    for (const x of [3.3, 11.6]) g.frente(x, x + 1.1, z + 0.1, z + 2.2, 1.8, OSCURO)
    for (const x of [5.2, 7.0, 8.8, 10.4])
      g.frente(x, x + 1.2, z + 0.9, z + 2.1, 1.8, VIDRIO, Material.vidrio)
  }
  for (let i = 0; i < 10; i++)
    g.caja(6.2 + i * 0.36, 0.2, 0, 6.56 + i * 0.36, 1.6, 0.3 * (i + 1), '#bdb7ab', {
      detalle: true,
    })
  for (const x of [0.6, LARGO - 2.0]) {
    for (const k of [0, 1, 2]) {
      g.frente(x, x + 1.4, k * NIVEL + 0.8, k * NIVEL + 2.3, -0.4, VIDRIO, Material.vidrio)
      if (k > 0)
        g.frente(
          x - 0.1,
          x + 1.5,
          k * NIVEL + 0.1,
          k * NIVEL + 1.1,
          -0.42,
          '#26272a',
          Material.barandal,
        )
    }
  }
  // Muro posterior: columnas de ventanas, cinco en el cuerpo y una por torre.
  for (let k = 0; k < 3; k++) {
    for (const x of [0.8, LARGO - 1.8])
      g.atras(x, x + 1.0, k * NIVEL + 0.9, k * NIVEL + 2.3, FONDO, VIDRIO, Material.vidrio)
    for (let i = 0; i < 5; i++) {
      const x = 3.4 + i * 2.0
      g.atras(x, x + 1.2, k * NIVEL + 0.9, k * NIVEL + 2.3, FONDO, VIDRIO, Material.vidrio)
    }
  }
  if (claro) {
    // Tipo B: franjas oscuras de ventana corrida en cada nivel de las torres y un tinaco en la azotea.
    for (const x of [0.2, LARGO - 2.4])
      for (const k of [0, 1, 2])
        g.frente(x, x + 2.2, k * NIVEL + 1.4, k * NIVEL + 1.9, -0.4, OSCURO)
  }
  g.caja(10.5, 5.5, H, 11.9, 6.9, H + 1.5, '#ebebea', { detalle: true })
  g.planta(4.2, -0.5, 'dalea', 0.55)
  g.planta(11.8, -0.5, 'tronadora', 0.6)
  return g.fin(LARGO, [0, NIVEL, 2 * NIVEL, H])
}

/** Frente y fondo de las casas de Los Robles, en metros: la disposición escala a lo hondo desde este fondo. */
export const ANCHO_DE_ROBLES = 6
export const FONDO_DE_ROBLES = 13
/** Largo (a lo ancho de la fachada) y fondo de la casa club de Los Robles. */
const LARGO_CLUB = 14
export const FONDO_DE_CLUB = 11

const PLANTAS_ROBLES = [0, 3.1, 6.0]
/** Las azoteas de Los Robles se ven blancas en la captura satelital. */
const AZOTEA_ROBLES = '#efece6'
const TRAVERTINO = '#d6b878'
const MARCO_NEGRO = '#2a2b2e'
const MADERA = '#6e3b2b'
const PIEDRA_OSCURA = '#5a5a5c'

/** Jardín de Los Robles: losas de concreto con juntas de pasto, y dos matas junto a la fachada. */
function jardinRobles(g: Malla): void {
  const a = ANCHO_DE_ROBLES
  const fondo = JARDIN_ROBLES
  g.suelo(0, -fondo, a, 0, 0.03, CONCRETO, Material.adoquin)
  for (const x of [1.5, 3.0, 4.5])
    g.suelo(x - 0.06, -fondo, x + 0.06, 0, 0.05, PASTO, Material.pasto)
  for (const y of [-1.5, -3.0])
    if (y > -fondo) g.suelo(0, y - 0.06, a, y + 0.06, 0.05, PASTO, Material.pasto)
  g.planta(0.5, -0.7, 'dalea', 0.5)
  g.planta(a - 1.2, -Math.min(2.6, fondo - 0.8), 'lluvia-de-oro')
}

/** Cuerpo de dos plantas con azotea y parapeto, común a las cuatro casas de Los Robles. */
function cuerpoRobles(g: Malla): void {
  g.caja(0, 0, 0, ANCHO_DE_ROBLES, FONDO_DE_ROBLES, 3.1, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
  })
  g.caja(0, 0, 3.1, ANCHO_DE_ROBLES, FONDO_DE_ROBLES, 6.0, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
    borde: true,
  })
  // Muro posterior: dos ventanas por planta.
  for (const z of [1.0, 4.0])
    for (const x of [0.9, 3.5])
      g.atras(x, x + 1.3, z, z + 1.4, FONDO_DE_ROBLES, VIDRIO, Material.vidrio)
}

/** Acacia: marco de piedra gris con ventana de marco blanco y columna de piedra. */
function modeloAcacia(): ModeloCasa {
  const g = new Malla()
  cuerpoRobles(g)
  g.caja(0.9, -0.3, 0, 1.6, 0.1, 6.0, PIEDRA_OSCURA, { material: Material.piedra })
  g.caja(2.0, -0.5, 3.3, 5.0, 0.1, 5.8, PIEDRA_OSCURA, { material: Material.piedra })
  g.frente(2.3, 4.7, 3.55, 5.55, -0.5, '#f3f1ea')
  g.frente(2.5, 4.5, 3.75, 5.35, -0.52, VIDRIO, Material.vidrio)
  g.frente(1.9, 3.3, 1.4, 2.3, 0, MARCO_NEGRO, Material.persiana)
  g.frente(3.7, 4.7, 0, 2.3, 0, MADERA, Material.madera)
  g.caja(4.8, 3, 6.0, 6.0, 8, 7.3, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
    detalle: true,
  })
  jardinRobles(g)
  return g.fin(ANCHO_DE_ROBLES, PLANTAS_ROBLES)
}

/** Olivo: tres niveles, balcón con barandal de cristal, panel de travertino y pérgola negra en la azotea. */
function modeloOlivo(): ModeloCasa {
  const g = new Malla()
  const a = ANCHO_DE_ROBLES
  g.caja(0, 0, 0, a, FONDO_DE_ROBLES, 3.1, BLANCO, { azotea: true, colorAzotea: AZOTEA_ROBLES })
  g.caja(0, 1.4, 3.1, a, FONDO_DE_ROBLES, 6.0, BLANCO, { azotea: true, colorAzotea: AZOTEA_ROBLES })
  // Losa del balcón y fascia que vuela sobre él.
  g.caja(0, -1.3, 2.95, a, 1.4, 3.15, '#e9e6df')
  g.caja(0, -1.3, 5.9, a, FONDO_DE_ROBLES, 6.3, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
    borde: true,
  })
  g.frente(0.1, a - 0.1, 3.2, 4.2, -1.3, '#cfdce4', Material.barandal)
  g.frente(0.2, 2.0, 3.3, 5.8, 1.4, TRAVERTINO, Material.piedra)
  g.frente(2.2, 6.0, 3.3, 5.8, 1.38, MARCO_NEGRO)
  g.frente(2.35, 5.85, 3.45, 5.65, 1.36, '#e6e9ea', Material.vidrio)
  g.frente(0.4, 3.6, 0.05, 2.5, 0, '#222326')
  g.frente(0.55, 3.45, 0.2, 2.35, -0.02, '#5d6770', Material.vidrio)
  g.frente(4.1, 5.2, 0, 2.3, 0, MADERA, Material.madera)
  // Azotea: muro de travertino al fondo, columnas y pérgola negra.
  g.caja(0.2, 5.0, 6.3, 4.2, 5.4, 7.6, TRAVERTINO, { material: Material.piedra })
  for (const [px, py] of [
    [0.5, 0.2],
    [5.5, 0.2],
    [0.5, 4.4],
    [5.5, 4.4],
  ] as const)
    g.caja(px, py, 6.3, px + 0.12, py + 0.12, 7.9, '#2f3033', { detalle: true })
  g.caja(0.3, 0.1, 7.9, 5.9, 4.7, 8.05, '#2f3033', { material: Material.pergola, detalle: true })
  jardinRobles(g)
  return g.fin(a, PLANTAS_ROBLES)
}

/** Roble: panel de travertino con ventana y balcón corrido con fondo oscuro y panel de piedra. */
function modeloRoble(): ModeloCasa {
  const g = new Malla()
  const a = ANCHO_DE_ROBLES
  cuerpoRobles(g)
  g.caja(0, -0.15, 3.1, 3.0, 0.05, 6.0, TRAVERTINO, { material: Material.piedra })
  g.frente(0.45, 2.6, 3.9, 5.4, -0.17, MARCO_NEGRO)
  g.frente(0.6, 2.45, 4.0, 5.3, -0.19, VIDRIO, Material.vidrio)
  // Balcón: losa, fascia blanca arriba, fondo oscuro, panel de piedra y cortinas de cristal.
  g.caja(3.0, -1.0, 2.95, a, 0, 3.1, '#e9e6df')
  g.caja(3.0, -1.0, 5.5, a, 0, 6.0, BLANCO)
  g.frente(3.0, a, 3.1, 5.5, 0, '#1f2227')
  g.frente(3.6, 4.8, 3.4, 5.0, -0.02, PIEDRA_OSCURA, Material.piedra)
  g.frente(4.9, 5.9, 3.2, 5.4, -0.02, '#e8eaeb', Material.vidrio)
  g.frente(3.0, a, 3.1, 4.1, -1.0, '#c9d6de', Material.barandal)
  g.frente(0.3, 1.2, 0, 2.5, 0, '#2b2c2f', Material.persiana)
  g.frente(1.6, 2.6, 1.9, 2.4, 0, MARCO_NEGRO)
  g.frente(3.6, 4.6, 0, 2.3, 0, MADERA, Material.madera)
  g.frente(4.9, 5.8, 1.0, 2.2, 0, VIDRIO, Material.vidrio)
  g.caja(0.2, 6, 6.0, 2.2, 9, 7.3, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
    detalle: true,
  })
  jardinRobles(g)
  return g.fin(a, PLANTAS_ROBLES)
}

/** Encino: bloque blanco con ventana vertical, panel de travertino con ventanal y pérgola negra. */
function modeloEncino(): ModeloCasa {
  const g = new Malla()
  const a = ANCHO_DE_ROBLES
  cuerpoRobles(g)
  g.caja(3.1, -0.15, 3.1, a, 0.05, 6.0, TRAVERTINO, { material: Material.piedra })
  g.caja(0, -0.15, 3.1, 0.5, 0.05, 6.0, TRAVERTINO, { material: Material.piedra })
  g.frente(0.9, 1.3, 3.9, 5.3, 0, MARCO_NEGRO)
  g.frente(3.5, 5.7, 3.9, 5.4, -0.17, MARCO_NEGRO)
  g.frente(3.65, 5.55, 4.05, 5.25, -0.19, '#e6e9ea', Material.vidrio)
  g.frente(1.2, 2.5, 0, 2.5, 0, '#2b2c2f', Material.persiana)
  g.frente(2.7, 3.5, 1.9, 2.4, 0, MARCO_NEGRO)
  g.frente(3.7, 4.5, 0, 2.3, 0, MADERA, Material.madera)
  g.frente(4.75, 5.4, 0.2, 2.4, 0, VIDRIO, Material.vidrio)
  for (const [px, py] of [
    [1.0, 1.0],
    [5.4, 1.0],
    [1.0, 5.0],
    [5.4, 5.0],
  ] as const)
    g.caja(px, py, 6.0, px + 0.12, py + 0.12, 7.6, '#2f3033', { detalle: true })
  g.caja(0.8, 0.8, 7.6, 5.8, 5.6, 7.75, '#2f3033', { material: Material.pergola, detalle: true })
  g.caja(4.8, 6.5, 6.0, a, 9.5, 7.2, BLANCO, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
    detalle: true,
  })
  jardinRobles(g)
  return g.fin(a, PLANTAS_ROBLES)
}

/**
 * Casa club de Los Robles (mira a -y, hacia la alberca): dos plantas blancas, marco de travertino alrededor de las
 * ventanas de arriba, planta baja de vidrio con marco negro y una losa que vuela sobre la terraza. Sale de las fotos
 * de la casa club del propietario.
 */
function modeloCasaClub(): ModeloCasa {
  const g = new Malla()
  const BLANCO_C = '#f1efe9'
  g.caja(0, 0, 0, LARGO_CLUB, FONDO_DE_CLUB, 3.2, BLANCO_C, {
    azotea: true,
    colorAzotea: AZOTEA_ROBLES,
  })
  g.caja(2, 0, 3.2, 11, FONDO_DE_CLUB, 6.6, BLANCO_C, {
    azotea: true,
    borde: true,
    colorBorde: '#e4e1d8',
  })
  g.caja(2.0, -0.6, 3.5, 11.0, 0.1, 6.2, TRAVERTINO, { material: Material.piedra })
  g.frente(2.6, 10.4, 4.0, 5.8, -0.62, MARCO_NEGRO)
  g.frente(2.75, 10.25, 4.15, 5.65, -0.64, '#4f7fa8', Material.vidrio)
  g.frente(0.8, 13.2, 0.15, 2.9, 0, '#1d1e21')
  for (let i = 0; i < 6; i++)
    g.frente(1.0 + i * 2.0, 2.8 + i * 2.0, 0.3, 2.75, -0.02, VIDRIO, Material.vidrio)
  g.caja(8, -2.5, 3.0, LARGO_CLUB, 0, 3.25, '#f5f3ee')
  for (const x of [2.5, 6.0, 9.5])
    g.atras(x, x + 1.5, 1.0, 2.6, FONDO_DE_CLUB, VIDRIO, Material.vidrio)
  g.caja(9.5, 7, 6.6, 11, 9, 7.6, '#ebebea', { detalle: true })
  g.planta(0.4, -0.8, 'tronadora', 0.5)
  g.planta(LARGO_CLUB - 0.4, -0.8, 'dalea', 0.5)
  return g.fin(LARGO_CLUB, [0, 3.2, 6.6])
}

/** Módulo de los edificios de Condominio Sabbia, en metros: 16 de frente y 14 de fondo, con cuatro niveles. */
export const ANCHO_DE_SABBIA = 16
export const FONDO_DE_SABBIA = 14
const NIVEL_SABBIA = 3.1
/** Son edificios de departamentos: cuatro niveles, unos 12 m. */
const NIVELES_SABBIA = 4
const NIVELES = [0, 1, 2, 3] as const
/** Las azoteas de Sabbia son de membrana terracota con parapeto blanco, como se ve en la captura satelital. */
const TECHO_SABBIA = '#c4573b'
const GRIS_SABBIA = '#3b3d43'
const AZUL_SABBIA = '#a9bbcb'

/** Cuánto sale del frente cada hilera de cajones, en metros del modelo. */
export const FONDO_DE_CAJONES = 5.4

/**
 * Dos hileras de cajones: una al pie del edificio y otra modelada 100 m por delante, que el shader (`casasLayer.ts`)
 * corre hasta la orilla de la calle de cada módulo. El pavimento corrido que las une lo pone el mapa (`sabbia.ts`).
 */
function cajonesAlFrente(g: Malla, ancho: number): void {
  const n = Math.floor(ancho / 2.6)
  for (let k = 0; k < n; k++) {
    const x = (k * ancho) / n
    for (const y of [0, -100])
      g.suelo(
        x + 0.2,
        y - FONDO_DE_CAJONES,
        x + ancho / n - 0.2,
        y - 0.3,
        0.05,
        CONCRETO,
        Material.adoquin,
      )
  }
}

/**
 * Módulo de los edificios de Condominio Sabbia (mira a -y, hacia la calle): cuatro niveles de muro blanco, dos alas
 * de muro gris oscuro con ventanal y balcón de losa blanca con barandal de cristal, y entre ellas el núcleo de la
 * escalera, abierto, con fascias gris azulado y un cuerpo más alto sobre la azotea. La azotea es terracota con su
 * parapeto, un patio de luz blanco al centro y una pérgola negra sobre cada ala. Sale de las fotos del propietario.
 */
function modeloSabbia(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_SABBIA
  const F = FONDO_DE_SABBIA
  const H = NIVELES_SABBIA * NIVEL_SABBIA
  const P = 1.7
  g.caja(0, P, 0, A, F, H, '#f1efe9', {
    azotea: true,
    colorAzotea: TECHO_SABBIA,
    borde: true,
    colorBorde: '#efece6',
  })
  for (const [x0, x1, oscuro0, oscuro1] of [
    [0.2, 5.8, 1.2, 5.8],
    [A - 5.8, A - 0.2, A - 5.8, A - 1.2],
  ] as const) {
    // Ala de muro blanco con un panel gris oscuro que enmarca los ventanales (de cuatro niveles) y, delante, la losa
    // blanca de cada balcón con su barandal de cristal.
    g.caja(x0, P - 0.15, 0, x1, P, H, '#f1efe9')
    g.caja(oscuro0, P - 0.3, 0, oscuro1, P, H, GRIS_SABBIA)
    for (const k of NIVELES) {
      const z = k * NIVEL_SABBIA
      g.frente(oscuro0 + 0.5, oscuro1 - 0.5, z + 0.45, z + 2.7, P - 0.3, '#1d1e21')
      g.frente(oscuro0 + 0.65, oscuro1 - 0.65, z + 0.6, z + 2.55, P - 0.32, VIDRIO, Material.vidrio)
    }
    for (const z of [NIVEL_SABBIA, 2 * NIVEL_SABBIA, 3 * NIVEL_SABBIA, H]) {
      g.caja(x0 - 0.2, 0, z - 0.22, x1 + 0.2, P, z, '#f6f4ee')
      if (z < H) g.frente(x0 - 0.1, x1 + 0.1, z + 0.05, z + 1.0, 0, '#c9dbe6', Material.vidrio)
    }
    // Pérgola negra sobre el ala.
    for (const [px, py] of [
      [x0 + 0.3, 0.4],
      [x1 - 0.42, 0.4],
      [x0 + 0.3, 4.2],
      [x1 - 0.42, 4.2],
    ] as const)
      g.caja(px, py, H, px + 0.12, py + 0.12, H + 2.4, '#2f3033', { detalle: true })
    g.caja(x0, 0.3, H + 2.4, x1, 4.5, H + 2.55, '#2f3033', {
      material: Material.pergola,
      detalle: true,
    })
  }
  // Núcleo de la escalera: hueco oscuro, fascias gris azulado en cada nivel y un cuerpo alto sobre la azotea.
  g.frente(6.3, A - 6.3, 0.1, H - 0.3, P, '#2a2c30', Material.persiana)
  for (const z of [NIVEL_SABBIA, 2 * NIVEL_SABBIA, 3 * NIVEL_SABBIA])
    g.caja(6.1, P - 0.5, z - 0.7, A - 6.1, P, z + 0.2, AZUL_SABBIA)
  g.caja(5.9, P - 0.5, H - 0.4, A - 5.9, P + 3, H + 1.3, AZUL_SABBIA, {
    azotea: true,
    colorAzotea: '#b4c2cf',
  })
  g.frente(7.3, A - 7.3, 0.05, 2.4, P - 0.3, '#222326')
  // Patio de luz al centro de la azotea.
  g.caja(6, 7.5, H, 10, 11.5, H + 0.5, '#f6f5f2', { detalle: true })
  // Muro posterior: cuatro ventanas por nivel.
  for (const k of NIVELES)
    for (const x of [1.2, 4.2, A - 5.4, A - 2.4])
      g.atras(
        x,
        x + 1.3,
        k * NIVEL_SABBIA + 0.9,
        k * NIVEL_SABBIA + 2.3,
        F,
        VIDRIO,
        Material.vidrio,
      )
  cajonesAlFrente(g, A)
  return g.fin(A, [0, ...NIVELES.map((k) => (k + 1) * NIVEL_SABBIA)])
}

/** Frente y fondo de la zona de fogatero de Sabbia, en metros. */
export const ANCHO_DE_FOGATERO = 14
export const FONDO_DE_FOGATERO = 10

/**
 * Zona de fogatero de Sabbia, junto a la alberca (de la foto del propietario): piso de piedra laja, dos fogones
 * redondos de concreto negro con su banca curva alrededor, abierta hacia el frente (-y), y un macizo de grava con
 * plantas y rocas al fondo. No tiene techo ni muros: lo más alto es la banca.
 */
function modeloFogatero(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_FOGATERO
  const F = FONDO_DE_FOGATERO
  const NEGRO = '#35363b'
  g.suelo(0, 0, A, F, 0.06, '#a39a8b', Material.piedra)
  // Macizo de grava y plantas al fondo, con un bordillo negro como el de la foto.
  g.caja(0.4, F - 2.6, 0.06, A - 0.4, F - 2.45, 0.3, NEGRO)
  g.suelo(0.4, F - 2.45, A - 0.4, F - 0.3, 0.12, '#7a6f60')
  for (const [x, y, r] of [
    [2.2, F - 1.4, 0.5],
    [5.4, F - 1.1, 0.4],
    [8.8, F - 1.5, 0.55],
    [11.8, F - 1.2, 0.45],
  ] as const)
    g.planta(x, y, 'dalea', r)
  g.caja(3.4, F - 1.9, 0.12, 4.1, F - 1.3, 0.5, '#8d887e')
  g.caja(9.8, F - 1.9, 0.12, 10.6, F - 1.2, 0.45, '#8d887e')
  // Dos fogones: brocal macizo con la brasa al centro y banca en arco abierta hacia el frente.
  for (const cx of [A * 0.27, A * 0.73]) {
    const cy = 4.1
    g.sector(cx, cy, 0.55, 1.05, 0, 0.55, 0, Math.PI * 2, '#3d3e43', 8)
    g.sector(cx, cy, 0, 0.55, 0, 0.25, 0, Math.PI * 2, '#201c19', 8)
    g.sector(cx, cy, 2.1, 2.7, 0, 0.48, -Math.PI * 0.25, Math.PI * 1.25, NEGRO, 10)
  }
  return g.fin(A)
}

/** Medidas de los modelos de Zuri: dos casas de dos plantas y su edificio de amenidades, en metros. */
export const ANCHO_DE_ZURI_A = 6.5
export const ANCHO_DE_ZURI_B = 7
export const FONDO_DE_ZURI = 10
export const ANCHO_DE_AMENIDADES_ZURI = 20
export const FONDO_DE_AMENIDADES_ZURI = 9

const PIEDRA_ZURI = '#7a766d'
const NEGRO_ZURI = '#232327'

/**
 * Casa Zuri A (foto del propietario): dos plantas de muro blanco, un cajón negro que vuela sobre la entrada con un
 * paño de piedra gris y un ventanal, puerta negra con vidrios esmerilados junto a una columna de piedra, y en la
 * azotea una pérgola de tablillas negras sobre un jardín.
 */
function modeloZuriA(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ZURI_A
  const F = FONDO_DE_ZURI
  g.caja(0, 0, 0, A, F, 6.0, BLANCO, { azotea: true, borde: true })
  // Muro blanco más alto a la derecha de la azotea, donde se levanta la pérgola.
  g.caja(2.6, 0, 6.0, A, 8, 7.0, BLANCO, { azotea: true, borde: true })
  // Cajón negro sobre la entrada: paño de piedra a la izquierda y ventanal a la derecha.
  g.caja(0.9, -0.55, 3.0, A, 0.05, 5.7, NEGRO_ZURI)
  g.caja(1.1, -0.65, 3.2, 3.6, -0.5, 5.5, PIEDRA_ZURI, { material: Material.piedra })
  g.frente(3.9, 6.2, 3.3, 5.4, -0.55, '#86a6b8', Material.vidrio)
  // Planta baja: columna de piedra, puerta negra de vidrios horizontales y cochera de persiana.
  g.caja(2.2, -0.3, 0, 3.3, 0.2, 3.0, PIEDRA_ZURI, { material: Material.piedra })
  g.frente(3.5, 4.6, 0, 2.5, 0, NEGRO_ZURI)
  g.frente(3.7, 4.4, 0.5, 2.1, -0.03, '#e8e4d8', Material.vidrio)
  g.frente(0.3, 1.9, 0, 2.4, 0, '#4a4a4e', Material.persiana)
  g.frente(0.35, 0.8, 3.4, 5.0, 0, NEGRO_ZURI)
  for (const x of [0.5, 1.4, 2.1]) g.planta(x, 4, 'tronadora', 0.45, 6)
  g.caja(3.0, 2.5, 7.0, 6.2, 7.0, 7.15, '#8a7358', { detalle: true })
  for (const x of [3.4, 4.3, 5.2, 5.9]) g.planta(x, 3.5, 'tronadora', 0.3, 7.15)
  // Pérgola de tablillas negras sobre el jardín de la azotea.
  for (const [px, py] of [
    [2.8, 1.0],
    [6.2, 1.0],
    [2.8, 6.5],
    [6.2, 6.5],
  ] as const)
    g.caja(px - 0.05, py, 7.0, px + 0.05, py + 0.1, 8.3, NEGRO_ZURI, { detalle: true })
  g.caja(2.7, 1.0, 8.3, 6.3, 6.6, 8.45, NEGRO_ZURI, { material: Material.pergola, detalle: true })
  jardin(g, A, true, JARDIN_ZURI)
  return g.fin(A, [0, 3, 6])
}

/**
 * Casa Zuri B (foto del propietario): dos plantas de muro gris claro, un cajón negro con un ventanal de cuatro
 * paños que vuela a la izquierda y un paño de piedra a su derecha, puerta de madera oscura con luz y dos ventanas
 * altas y angostas en el muro de la derecha.
 */
function modeloZuriB(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ZURI_B
  const F = FONDO_DE_ZURI
  g.caja(0, 0, 0, A, F, 6.0, '#d9d9e0', { azotea: true, borde: true, colorBorde: BLANCO })
  g.caja(0, -0.6, 3.0, 5.1, 0.05, 5.8, NEGRO_ZURI)
  g.frente(0.3, 3.3, 3.3, 5.5, -0.6, '#86a6b8', Material.vidrio)
  g.caja(3.4, -0.7, 3.2, 4.9, -0.55, 5.6, PIEDRA_ZURI, { material: Material.piedra })
  // Puerta de madera oscura bajo el cajón, con su nicho iluminado, y cochera de persiana a la izquierda.
  g.frente(4.0, 5.0, 0, 2.4, 0, '#5b3b25', Material.madera)
  g.frente(5.2, 5.6, 0, 2.5, 0, BLANCO)
  g.frente(0.3, 2.6, 0, 2.4, 0, '#3b3b40', Material.persiana)
  // Ventanas altas y angostas del muro derecho, con marco negro.
  for (const [z0, z1] of [
    [0.9, 2.7],
    [3.5, 5.3],
  ] as const) {
    g.frente(5.95, 6.5, z0 - 0.08, z1 + 0.08, 0.02, NEGRO_ZURI)
    g.frente(6.0, 6.45, z0, z1, -0.02, '#e8e4d8', Material.vidrio)
  }
  jardin(g, A, true, JARDIN_ZURI)
  return g.fin(A, [0, 3, 6])
}

/**
 * Edificio de amenidades de Zuri (foto del propietario): una planta baja larga de muro blanco con un bloque de piedra
 * gris a la derecha, una pérgola de vigas blancas a la izquierda, una puerta de vidrio negro al centro y, delante,
 * dos muros de piedra volcánica en terraza con jardín.
 */
function modeloAmenidadesZuri(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_AMENIDADES_ZURI
  const F = FONDO_DE_AMENIDADES_ZURI
  const BASALTO = '#4a4743'
  g.caja(0, 0, 0, A, F, 3.6, BLANCO, { azotea: true, borde: true })
  g.caja(A - 5.5, -0.2, 0, A, F, 4.3, '#8a8a8d', {
    material: Material.piedra,
    azotea: true,
    borde: true,
  })
  g.frente(8.2, 11.4, 0, 3.0, 0, '#1d1f22', Material.vidrio)
  g.frente(1.2, 6.5, 0.5, 2.6, 0, '#2c3036', Material.vidrio)
  // Pérgola de vigas blancas a la izquierda, sobre dos pilares.
  for (let x = 0; x <= 8.5; x += 1.4)
    g.caja(x, -3, 3.2, x + 0.25, 0.1, 3.45, '#f4f2ee', { detalle: true })
  for (const x of [0.1, 8.4]) g.caja(x, -3, 0, x + 0.25, -2.75, 3.2, '#f4f2ee', { detalle: true })
  // Muros de piedra volcánica en terraza delante del edificio, con un hueco para la escalera.
  g.caja(-1, -5.6, 0, 8.6, -4.6, 1.1, BASALTO, { material: Material.piedra })
  g.caja(10.8, -5.6, 0, A + 1, -4.6, 1.1, BASALTO, { material: Material.piedra })
  g.caja(-1, -3.6, 0, 9, -3.0, 0.7, BASALTO, { material: Material.piedra })
  g.suelo(-1, -5, A + 1, -1.2, 0.05, '#7fae4d', Material.pasto)
  g.suelo(8.6, -5.6, 10.8, 0, 0.07, '#a39a8b', Material.piedra)
  for (const x of [13.5, 15.5, 17.5]) g.planta(x, -3.2, 'salvia', 0.55)
  g.planta(3, -3.9, 'dalea', 0.5)
  g.planta(A + 0.5, -2.2, 'tronadora', 0.5)
  return g.fin(A, [0, 3.6])
}

/** Medidas de los modelos de Xentric Anáhuac: la bahía de sus alas y el pabellón del estacionamiento, en metros. */
export const ANCHO_DE_XENTRIC = 5.2
export const FONDO_DE_XENTRIC = 13
export const ANCHO_DE_PABELLON = 10
export const FONDO_DE_PABELLON = 16

/**
 * Bahía de las alas de Xentric Anáhuac (mira a -y, hacia el estacionamiento): planta baja y segundo nivel de locales
 * detrás de un corredor con columnas, y encima tres niveles de suites que avanzan hasta la línea de las columnas, con
 * ventanal de marco oscuro, tira de madera y, en el primero y el tercero, balcón de losa oscura con barandal de cristal.
 * Cinco niveles, unos 20 m (los dos primeros, de plaza, son altos). Sale del plano de rentas y de las fotos del propietario.
 */
function modeloXentricBahia(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_XENTRIC
  const F = FONDO_DE_XENTRIC
  const R = 2.8
  const Z2 = 5.2
  const Z3 = 10
  const H = 19.9
  const OSCURO = '#2d2f34'
  const CRISTAL = '#cfdce4'
  // Un solo color en todo el muro: con tonos distintos, la punta de un ala se veía parchada.
  const MURO = '#e8e3d8'
  g.caja(0, R, 0, A, F, Z3, MURO)
  g.caja(0, 0, Z3, A, F, H, MURO, {
    azotea: true,
    colorAzotea: '#bdb8ae',
    borde: true,
    colorBorde: '#efece6',
  })
  // Pilastras de todo el fondo del corredor: en la punta de un ala lo cierran por el costado.
  for (const x of [0, A - 0.5]) g.caja(x, 0, 0, x + 0.5, R, Z3, MURO)
  g.caja(0, 0, Z2 - 0.3, A, R, Z2, MURO)
  for (const [z, alto] of [
    [0.15, 4.2],
    [Z2 + 0.15, 3.8],
  ] as const) {
    g.frente(0.6, A - 0.6, z, z + alto, R, OSCURO)
    g.frente(0.75, A - 0.75, z + 0.15, z + alto - 0.15, R, VIDRIO, Material.vidrio)
  }
  g.frente(0.5, A - 0.5, Z2, Z2 + 1.1, 0.15, CRISTAL, Material.barandal)
  for (const k of [0, 1, 2]) {
    const z = Z3 + k * 3.3
    g.frente(0.7, A - 1.6, z + 0.5, z + 2.7, 0, OSCURO)
    g.frente(0.85, A - 1.75, z + 0.65, z + 2.55, 0, VIDRIO, Material.vidrio)
    g.frente(A - 1.3, A - 0.5, z + 0.2, z + 3.0, 0, '#a97c50', Material.madera)
    if (k !== 1) {
      g.caja(0.4, -1.4, z, A - 0.4, 0, z + 0.25, '#3b3c41', { detalle: true })
      g.frente(0.4, A - 0.4, z + 0.25, z + 1.35, -1.4, CRISTAL, Material.barandal)
    }
  }
  g.caja(1, F - 5, H, A - 1, F - 2, H + 0.9, '#bdb8ae', { detalle: true })
  for (const z of [Z2, Z3, Z3 + 3.3, Z3 + 6.6])
    g.atras(1, A - 1, z + 0.9, z + 2.3, F, VIDRIO, Material.vidrio)
  g.planta(A / 2, 1.4, 'dalea', 0.4)
  return g.fin(A, [0, 5.2, 10, 13.3, 16.6, 19.9])
}

/**
 * Pabellón del estacionamiento de Xentric Anáhuac (mira a -y): dos niveles de muro blanco con la planta baja de
 * cristal bajo una marquesina, un paño color arena arriba y la azotea blanca tras su parapeto. Lo estiran las piezas
 * de distinto tamaño (los pabellones del centro y el de Domino's).
 */
function modeloXentricPabellon(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PABELLON
  const F = FONDO_DE_PABELLON
  const H = 7.4
  g.caja(0, 0, 0, A, F, H, '#efede8', {
    azotea: true,
    colorAzotea: '#f4f2ec',
    borde: true,
    colorBorde: '#e6e2d9',
  })
  g.frente(0.6, A - 0.6, 0.2, 3.0, 0, '#2d2f34')
  g.frente(0.75, A - 0.75, 0.35, 2.85, 0, VIDRIO, Material.vidrio)
  g.frente(0.5, A - 0.5, 3.5, H - 0.4, 0, '#c4bbaa')
  // Segundo piso: una tira de ventanas sobre el paño.
  g.frente(1.4, A - 1.4, 4.2, 6.5, 0, '#2d2f34')
  g.frente(1.55, A - 1.55, 4.35, 6.35, 0, VIDRIO, Material.vidrio)
  g.caja(0, -1, 3.2, A, 0, 3.4, '#e6e2d9', { detalle: true })
  g.atras(1, A - 1, 1, 2.6, F, VIDRIO, Material.vidrio)
  g.atras(1, A - 1, 4.3, 6.4, F, VIDRIO, Material.vidrio)
  g.planta(1, -1.6, 'dalea', 0.45)
  g.planta(A - 1, -1.6, 'tronadora', 0.45)
  return g.fin(A, [0, 3.7, 7.4])
}

/** Caseta de acceso de Xentric Anáhuac: largo de la marquesina y fondo, en metros. */
export const ANCHO_DE_CASETA = 15
export const FONDO_DE_CASETA = 6

/**
 * Caseta de acceso de Xentric Anáhuac (mira a -y, hacia quien llega): una caseta de concreto aparente con ventana
 * corrida y puerta, bajo una marquesina blanca sobre dos columnas negras, con el rótulo de las suites. Sale de la foto
 * del propietario.
 */
function modeloXentricCaseta(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CASETA
  const F = FONDO_DE_CASETA
  const NEGRO = '#26272a'
  g.caja(0, 0, 5, A, F, 6.1, '#f3f1ec', { azotea: true, colorAzotea: '#e6e3dc' })
  for (const x of [3.6, A - 3.6]) g.caja(x, 0.8, 0, x + 0.4, 1.2, 5, NEGRO)
  g.caja(5.2, 1.6, 0, 9.8, 4.8, 3, '#9b9a95', {
    material: Material.piedra,
    azotea: true,
    colorAzotea: '#7d7c78',
  })
  g.frente(5.6, 8.4, 1.1, 2.1, 1.6, NEGRO)
  g.frente(5.7, 8.3, 1.2, 2.0, 1.6, VIDRIO, Material.vidrio)
  g.frente(1.3, 3.5, 5.3, 5.8, 0, '#7a5236')
  g.caja(0.4, 0.4, 0, 3, 1, 0.25, '#bdb8ae', { detalle: true })
  g.planta(1.6, 1.8, 'dalea', 0.45)
  return g.fin(A)
}

/** Cristal gris de Paseo Zibatá (el de los demás modelos es azulado). */
const CRISTAL_GRIS = '#a3a5a9'

/** Parte [x0, x1] en tramos de unos `paso` metros: cada panel de cristal lleva su propio marco oscuro. */
function tramos(x0: number, x1: number, paso: number): [number, number][] {
  const n = Math.max(1, Math.round((x1 - x0) / paso))
  return Array.from({ length: n }, (_, k): [number, number] => [
    x0 + ((x1 - x0) * k) / n,
    x0 + ((x1 - x0) * (k + 1)) / n,
  ])
}

/** Colores de los rótulos de los locales de Paseo Zibatá, que se turnan por módulo. */
const LETREROS = ['#3d4a52', '#7a5236', '#d9d2c0', '#556352', '#8a3d34', '#3a3a3e']

/**
 * Locales de una fachada abierta, en módulos de unos 3,2 m: bajo la losa un escaparate con su rótulo de color encima,
 * y arriba una ventana, cada uno sobre el muro. Así el cristal no es un espejo corrido sino ventanas entre muro.
 * `poner` dibuja un plano de la fachada (de frente o de costado).
 */
function locales(
  poner: (a: number, b: number, z0: number, z1: number, color: string, m?: number) => void,
  x0: number,
  x1: number,
  paso: number,
): void {
  for (const [k, [t0, t1]] of tramos(x0, x1, paso).entries()) {
    poner(t0 + 0.15, t1 - 0.15, 3.05, 3.65, LETREROS[k % LETREROS.length] as string)
    poner(t0 + 0.45, t1 - 0.45, 0.4, 2.85, CRISTAL_GRIS, Material.vidrio)
    poner(t0 + 0.6, t1 - 0.6, 5.2, 7.4, CRISTAL_GRIS, Material.vidrio)
  }
}

/** Medidas de los modelos de Paseo Zibatá: el pabellón (frente de 25 m, fondo de 27) y la bahía de su edificio de atrás, en metros. */
export const ANCHO_DE_PASEO_PABELLON = 25
export const FONDO_DE_PASEO_PABELLON = 27
export const ANCHO_DE_PASEO_BAHIA = 7.5
export const FONDO_DE_PASEO_BAHIA = 13.5
export const ANCHO_DE_PASEO_OXXO = 12
export const FONDO_DE_PASEO_OXXO = 12

/**
 * Pabellón de Paseo Zibatá (mira a -y, hacia el andador): de vista abierta, no un bloque, y sin salirse de su huella.
 * La planta baja de cristal queda metida bajo la losa del balcón de la primera planta, que corre por el frente y los
 * dos costados con barandal metálico; detrás, el ventanal de arriba, y encima una cubierta plana de remate oscuro. Las
 * columnas delgadas del perímetro sostienen la losa y la cubierta, y una torre de piedra clara sube por una esquina del
 * frente. Sale de las fotos del propietario.
 */
function modeloPaseoPabellon(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PASEO_PABELLON
  const F = FONDO_DE_PASEO_PABELLON
  const OSCURO = '#2d2f34'
  const PIEDRA = '#cdc7b8'
  const D = 2.4
  // El cuerpo, metido D por el frente y los costados; la losa del balcón ocupa toda la huella.
  g.caja(D, D, 0, A - D, F, 8.5, '#b6ab98')
  g.caja(0, 0, 4, A, F, 4.4, '#8d8576')
  g.caja(-0.5, -0.5, 8.5, A + 0.5, F + 0.3, 9.2, '#3b3a3d', {
    azotea: true,
    colorAzotea: '#a4a4a6',
    borde: true,
    colorBorde: '#3b3a3d',
  })
  // Locales sobre el cuerpo metido, por el frente y los dos costados; el barandal va en el borde de la losa.
  locales((a, b, z0, z1, c, m) => g.frente(a, b, z0, z1, D, c, m), D + 0.8, A - D - 0.8, 3.2)
  for (const lado of [-1, 1] as const)
    locales(
      (a, b, z0, z1, c, m) => g.costado(a, b, z0, z1, lado < 0 ? D : A - D, lado, c, m),
      D + 0.8,
      F - 1,
      3.2,
    )
  g.frente(0.1, A - 0.1, 4.4, 5.5, 0.1, OSCURO, Material.barandal)
  for (const lado of [-1, 1] as const)
    g.costado(0.1, F - 0.1, 4.4, 5.5, lado < 0 ? 0.1 : A - 0.1, lado, OSCURO, Material.barandal)
  g.atras(D + 0.8, A - D - 0.8, 0.6, 3.4, F, CRISTAL_GRIS, Material.vidrio)
  g.atras(D + 0.8, A - D - 0.8, 5.2, 7.6, F, CRISTAL_GRIS, Material.vidrio)
  for (const x of [0.2, A / 3, (2 * A) / 3, A - 0.6])
    g.caja(x, 0.2, 0, x + 0.4, 0.6, 8.5, '#4a4a4e', { detalle: true })
  for (const y of [F / 3, (2 * F) / 3, F - 0.6])
    for (const x of [0.2, A - 0.6])
      g.caja(x, y, 0, x + 0.4, y + 0.4, 8.5, '#4a4a4e', { detalle: true })
  g.caja(A - 6.2, 0, 0, A - 3.4, D, 9.6, PIEDRA, {
    material: Material.piedra,
    azotea: true,
    colorAzotea: '#b9b3a4',
  })
  g.planta(2, -0.7, 'dalea', 0.45)
  g.planta(A - 7, -0.7, 'tronadora', 0.45)
  return g.fin(A, [0, 4.25, 8.5])
}

/**
 * Bahía de los edificios de Paseo Zibatá (mira a -y, hacia el andador): de vista abierta como el pabellón y dentro de
 * su huella. Planta baja de cristal metida bajo la losa del balcón de la primera planta, con barandal, el ventanal de
 * arriba y una cubierta plana de remate oscuro sobre dos columnas delgadas.
 */
function modeloPaseoBahia(punta = false, centro = 0): ModeloCasa {
  const g = new Malla()
  // En Centro Zibatá es blanca, con alero de madera y azotea verdosa.
  const alero = centro ? '#6b4f3a' : '#3b3a3d'
  const A = ANCHO_DE_PASEO_BAHIA
  const F = FONDO_DE_PASEO_BAHIA
  const OSCURO = '#2d2f34'
  const D = 1.9
  g.caja(0, D, 0, A, F, 8.7, centro ? BLANCO : '#b9ae9c')
  // En la punta de un ala la galería no sigue en otra bahía: un muro la cierra por el costado x = 0.
  if (punta) g.caja(-0.03, 0, 0, 0.3, D, 8.7, '#b9ae9c')
  g.caja(0, 0, 4, A, D, 4.4, centro ? BLANCO : '#8d8576')
  // En Centro (1) el techo va sin remate, para que las bahías se lean como uno solo, con la franja blanca del
  // pasillo al frente. El 2 es el mismo sin la franja: la esquina de atrás y el local suelto.
  if (centro === 1) g.caja(0, -0.3, 8.7, A, 4.5, 9.4, BLANCO)
  g.caja(0, centro === 1 ? 4.5 : -0.3, 8.7, A, F, 9.2, alero, {
    azotea: true,
    colorAzotea: centro ? '#9aa690' : '#a4a4a6',
    borde: !centro,
    colorBorde: alero,
  })
  locales((a, b, z0, z1, c, m) => g.frente(a, b, z0, z1, D, c, m), 0.3, A - 0.3, 3.4)
  // Sobre el muro blanco, el barandal oscuro se veía como una cebra: en Centro es un pasamanos.
  if (centro) g.frente(0, A, 5.3, 5.5, 0.1, OSCURO)
  else g.frente(0.1, A - 0.1, 4.4, 5.5, 0.1, OSCURO, Material.barandal)
  for (const x of [0.1, A - 0.4]) g.caja(x, 0.1, 0, x + 0.3, 0.4, 8.7, '#4a4a4e', { detalle: true })
  // La espalda de Centro Zibatá, la que ve el colegio, es un muro gris ciego.
  if (centro) g.atras(0, A, 0, 8.7, F + 0.03, '#55524d')
  else {
    g.atras(1, A - 1, 0.8, 3.3, F, CRISTAL_GRIS, Material.vidrio)
    g.atras(1, A - 1, 5, 8, F, CRISTAL_GRIS, Material.vidrio)
  }
  return g.fin(A, [0, 4.35, 8.7])
}

/**
 * OXXO de Paseo Zibatá (mira a -y): un piso de muro crema con la franja superior café, el frente de cristal con su
 * rótulo gris y dos escalones de concreto. Sale de la foto del propietario.
 */
function modeloPaseoOxxo(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PASEO_OXXO
  const F = FONDO_DE_PASEO_OXXO
  g.caja(0, 0, 0, A, F, 5.2, '#eadfc2', { azotea: true, colorAzotea: '#b9b4a8' })
  g.frente(0, A, 3.5, 5.2, -0.15, '#5a3a2c')
  g.frente(1, A - 1, 0.5, 3.2, 0, '#2d2f34')
  g.frente(1.15, A - 1.15, 0.65, 3.05, 0, VIDRIO, Material.vidrio)
  g.frente(A / 2 - 2, A / 2 + 2, 3.65, 5, -0.3, '#6b6f76')
  g.caja(1.5, -1.6, 0, A - 1.5, 0, 0.4, '#bdb8ae', { detalle: true })
  g.atras(1, A - 1, 0.8, 3, F, VIDRIO, Material.vidrio)
  return g.fin(A, [0, 4.6])
}

/** Medidas de los modelos de Xentric Zibatá, en metros: el bloque de Anytime Fitness, el módulo de suites y la torre. */
export const ANCHO_DE_ANYTIME = 12.6
export const FONDO_DE_ANYTIME = 24.5
export const ANCHO_DE_SUITES = 7.5
export const FONDO_DE_SUITES = 13
export const ANCHO_DE_TORRE = 2
export const FONDO_DE_TORRE = 1.2

/**
 * Bloque de Anytime Fitness, en el extremo del ala (mira a -y, hacia el estacionamiento): dos niveles de muro gris
 * oscuro con una ventana corrida de marco azul por el frente y por el costado, y la planta baja de vidrio.
 */
function modeloXentricAnytime(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ANYTIME
  const F = FONDO_DE_ANYTIME
  const H = 2 * PISO
  g.caja(0, 0, 0, A, F, H, '#5b5e64', {
    azotea: true,
    colorAzotea: '#9a9a9c',
    borde: true,
    colorBorde: '#3b3c40',
  })
  g.frente(0.8, A - 0.8, PISO + 0.4, PISO + 2.4, 0, '#1f3f8f')
  g.frente(0.95, A - 0.95, PISO + 0.55, PISO + 2.25, 0, VIDRIO, Material.vidrio)
  g.frente(1, A - 1, 0.3, PISO - 0.4, 0, '#2d2f34')
  g.frente(1.15, A - 1.15, 0.45, PISO - 0.55, 0, VIDRIO, Material.vidrio)
  g.costado(2, F - 2, PISO + 0.4, PISO + 2.4, A, 1, '#1f3f8f')
  g.costado(2.15, F - 2.15, PISO + 0.55, PISO + 2.25, A, 1, VIDRIO, Material.vidrio)
  return g.fin(A)
}

/**
 * Módulo de suites de Xentric Zibatá, de cinco niveles (mira a -y, hacia la plaza, que ve un muro blanco con aletas
 * oscuras; los balcones dan a la espalda, a +y). Los dos primeros niveles son el podio, más oscuro.
 */
function modeloXentricSuites(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_SUITES
  const F = FONDO_DE_SUITES
  const OSCURO = '#2d2f34'
  g.caja(0, 0, 0, A, F, 2 * PISO, '#a9a59d')
  g.caja(0, 0, 2 * PISO, A, F, 5 * PISO, '#ece8de', {
    azotea: true,
    colorAzotea: '#bdb8ae',
    borde: true,
    colorBorde: '#efece6',
  })
  for (const x of [0, A - 0.5])
    g.caja(x, -0.3, 0, x + 0.5, 0, 5 * PISO, '#4a4d54', { detalle: true })
  for (const k of [0, 1]) g.atras(0.8, A - 0.8, k * PISO + 0.6, k * PISO + 2.6, F, '#3b3c41')
  for (const k of [2, 3, 4]) {
    const z = k * PISO
    g.frente(2.2, A - 2.2, z + 1, z + 2.2, 0, VIDRIO, Material.vidrio)
    g.atras(0.7, A - 1.6, z + 0.5, z + 2.7, F, OSCURO)
    g.atras(0.85, A - 1.75, z + 0.65, z + 2.55, F, VIDRIO, Material.vidrio)
    g.atras(A - 1.3, A - 0.5, z + 0.2, z + 3, F, '#a97c50', Material.madera)
    if (k !== 3) {
      g.caja(0.4, F, z, A - 0.4, F + 1.4, z + 0.25, '#3b3c41', { detalle: true })
      g.atras(0.4, A - 0.4, z + 0.25, z + 1.35, F + 1.4, '#cfdce4', Material.barandal)
    }
  }
  return g.fin(A)
}

/** Torre de concreto, de rótulo o de acento, junto a la entrada de la plaza. */
function modeloXentricTorre(): ModeloCasa {
  const g = new Malla()
  g.caja(0, 0, 0, ANCHO_DE_TORRE, FONDO_DE_TORRE, 3.5 * PISO, '#b9b5ac')
  g.caja(0.2, -0.05, 2.4 * PISO, ANCHO_DE_TORRE - 0.2, 0, 3.2 * PISO, '#5b5e64', { detalle: true })
  return g.fin(ANCHO_DE_TORRE)
}

/** Portales de entrada de los condominios: ancho (a lo largo del cruce de las calles) y fondo, en metros. */
export const ANCHO_DE_PORTAL_ROBLES = 16
export const FONDO_DE_PORTAL_ROBLES = 5
export const ANCHO_DE_PORTAL_ALTANA = 18
export const FONDO_DE_PORTAL_ALTANA = 4.5
export const ANCHO_DE_PORTAL_SABBIA = 25
export const FONDO_DE_PORTAL_SABBIA = 5.5
export const ANCHO_DE_PORTAL_DOSAGUAS = 18
export const FONDO_DE_PORTAL_DOSAGUAS = 6
export const ANCHO_DE_PORTAL_ZURI = 17
export const FONDO_DE_PORTAL_ZURI = 6

/** Una caseta de vigilancia con su ventana corrida de cara a quien llega (y = 0). */
function casetaDePortal(
  g: Malla,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  h: number,
  color: string,
): void {
  g.caja(x0, y0, 0, x1, y1, h, color, { azotea: true, colorAzotea: '#8c8b90' })
  g.frente(x0 + 0.5, x1 - 0.5, 1.0, 2.3, y0, '#2c3a44')
  g.frente(x0 + 0.65, x1 - 0.65, 1.15, 2.15, y0, VIDRIO, Material.vidrio)
}

/** Portal de Los Robles (mira a -y): viga de piedra clara sobre un pilar de madera cobriza y otro de piedra oscura, con la caseta blanca del rótulo. Sale de la foto del propietario. */
function modeloPortalRobles(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PORTAL_ROBLES
  const F = FONDO_DE_PORTAL_ROBLES
  // Las columnas sobresalen 5 cm: suben más que la viga y van por delante de ella.
  g.caja(0, -0.05, 0, 2.4, F + 0.05, 6.8, '#b3622f', { material: Material.madera })
  g.caja(A - 2.4, -0.05, 0, A, F + 0.05, 7.2, '#4b4c50', { material: Material.piedra })
  g.caja(0, 0, 4.6, A, F, 6.6, '#cfc6b2', {
    material: Material.piedra,
    azotea: true,
    colorAzotea: '#d8d1c0',
  })
  casetaDePortal(g, 6, 10, 1.4, 3.8, 3.2, BLANCO)
  g.planta(8, 0.7, 'dalea', 0.5)
  return g.fin(A)
}

/** Portal de Altana: pilar blanco central con zócalo oscuro y dos vigas grises que van a los pilares de los extremos. */
function modeloPortalAltana(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PORTAL_ALTANA
  const F = FONDO_DE_PORTAL_ALTANA
  g.caja(6.5, 0, 0, 11.5, F, 7.5, BLANCO, { azotea: true })
  g.caja(6.3, -0.2, 0, 11.7, F + 0.2, 1.3, '#3d3b3d', { material: Material.piedra })
  g.caja(1.8, 0.4, 5.4, 6.5, F - 0.4, 7, '#4a4a4d', { azotea: true, colorAzotea: '#5a5a5d' })
  g.caja(11.5, 0.4, 5.4, A - 1.8, F - 0.4, 7, '#4a4a4d', { azotea: true, colorAzotea: '#5a5a5d' })
  g.caja(0, 0, 0, 1.8, F, 6.8, BLANCO, { azotea: true })
  g.caja(A - 1.8, 0, 0, A, F, 6.8, BLANCO, { azotea: true })
  g.frente(7.3, 10.7, 1.9, 3.3, -0.2, '#2c3a44')
  g.frente(7.45, 10.55, 2.05, 3.15, -0.2, VIDRIO, Material.vidrio)
  g.planta(9, -0.6, 'maguey', 0.55)
  return g.fin(A)
}

/** Portal de Sabbia: losa gris oscura sobre un pilar de madera y otro claro, con la caseta azul claro al centro. Abarca sus dos salidas: los pilares quedan fuera de los carriles y la caseta en la isleta del centro. */
function modeloPortalSabbia(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PORTAL_SABBIA
  const F = FONDO_DE_PORTAL_SABBIA
  g.caja(0, 0, 5.4, A, F, 6.8, '#4d4e53', { azotea: true, colorAzotea: '#5b5c61' })
  g.caja(0, 0, 0, 2.4, F, 5.4, '#9b7656', { material: Material.madera })
  g.caja(A - 2.2, 0, 0, A, F, 5.4, '#dcd9d0')
  casetaDePortal(g, 9.4, 12.4, 1.2, F - 1.2, 3.2, '#cbd9e6')
  g.planta(10.9, 0.5, 'tronadora', 0.6)
  return g.fin(A)
}

/** Portal de Dosaguas: torre de piedra con remate rojo y caseta al centro, y una marquesina blanca a cada lado. */
function modeloPortalDosaguas(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PORTAL_DOSAGUAS
  const F = FONDO_DE_PORTAL_DOSAGUAS
  g.caja(6.6, 0.4, 0, 11.4, F - 0.4, 0.5, '#c9c2ac', { detalle: true })
  g.caja(7.2, 1, 0.5, 10.8, F - 1, 5, '#b9b19c', { material: Material.piedra })
  g.caja(8, 2, 5, 10, F - 2, 7.2, '#c1272d')
  g.caja(0, 0, 4.6, 7.2, F, 5.1, '#f4f3ee', { azotea: true })
  g.caja(10.8, 0, 4.6, A, F, 5.1, '#f4f3ee', { azotea: true })
  for (const x of [0.5, 6.3, 11.3, A - 0.9]) g.caja(x, 0.5, 0, x + 0.4, 0.9, 4.6, '#4a3a32')
  g.caja(11.5, F / 2 - 0.15, 0, A - 1, F / 2 + 0.15, 2.4, '#3c3633', { detalle: true })
  return g.fin(A)
}

/** Portal de Zuri: viga blanca sobre dos pilares de piedra gris y una caseta gris al centro con su techo saliente. */
function modeloPortalZuri(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_PORTAL_ZURI
  const F = FONDO_DE_PORTAL_ZURI
  g.caja(0, 0, 4.4, A, F, 5.8, '#f6f5f1', { azotea: true })
  g.caja(0, 0, 0, 2.2, F, 4.4, '#8a8378', { material: Material.piedra })
  g.caja(A - 2.2, 0, 0, A, F, 4.4, '#8a8378', { material: Material.piedra })
  casetaDePortal(g, 6.5, 10.5, 1.2, F - 1.2, 3.3, '#6d6c70')
  g.caja(6, 0.8, 3.3, 11, F - 0.8, 3.7, '#8c8b90', { azotea: true })
  g.planta(8.5, 0.5, 'tronadora', 0.9)
  return g.fin(A)
}

/** Medidas de la bahía de Plaza Zielo, en metros. */
export const ANCHO_DE_ZIELO = 8
export const FONDO_DE_ZIELO = 18

/**
 * Bahía de Plaza Zielo (mira a -y, hacia la entrada): losas de canto negro y grueso con barandal de cristal, y entre
 * ellas locales de cristal oscuro y un pilar de piedra. Atrás, el ala poniente lleva muro de cristal corrido y el
 * bloque oriente, balcones. En ese bloque (`piedra`) la última planta es hacia la entrada la caja de piedra del
 * gimnasio, ciega y metida tras el barandal, y la bahía junto al pasillo lleva en su costado el paño negro de la entrada
 * (`pano`). Sobre el pasillo
 * (`pasillo`) solo cruzan las losas y el techo: es un mismo edificio. Sale de las fotos del propietario, sin letreros.
 */
function modeloZielo(piedra = false, pano = false, pasillo = false): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ZIELO
  const F = FONDO_DE_ZIELO
  const NEGRO = '#202226'
  const PIEDRA = '#bcac92'
  const CRISTAL = '#526a79'
  // Muy claro: las fachadas al norte quedan en sombra y el barandal tiene que resaltar sobre las losas negras.
  const BARANDAL = '#e6f4f8'
  const D = 2.2
  // Donde atrás hay muro de cristal el cuerpo llega hasta él: si no, las puntas del ala quedan huecas.
  if (!pasillo) g.caja(0, D, 0, A, piedra ? F - D : F, 3 * PISO, '#d6c6a9')
  for (const z of [PISO, 2 * PISO]) g.caja(0, 0, z - 0.4, A, F, z + 0.2, NEGRO)
  // El remate: el techo corrido, o la caja de piedra con un alero atrás a la altura de ese techo. La cubierta clara va
  // aparte porque la sombra de azotea marcaría una junta por bahía.
  const techo = [3 * PISO - 0.4, 3 * PISO + 0.4, NEGRO] as const
  const remates: (readonly [number, number, number, number, string])[] = piedra
    ? [
        [D, F - D, 2 * PISO + 0.2, 3 * PISO + 1.6, PIEDRA],
        // Corto: más ancho taparía el cristal visto desde arriba.
        [F - D, F - 1.2, ...techo],
      ]
    : [[-0.3, F + 0.3, ...techo]]
  for (const [y0, y1, z0, z1, color] of remates) {
    g.caja(0, y0, z0, A, y1, z1, color)
    g.caja(0, y0 + 0.4, z1, A, y1 - 0.4, z1 + 0.06, '#c4c1b9')
  }
  if (piedra) g.frente(A / 2 - 0.12, A / 2 + 0.12, 2 * PISO + 1.1, 3 * PISO + 1, D, NEGRO)
  for (const z of pasillo ? [] : [0, PISO, 2 * PISO]) {
    // La piedra de la última planta solo es ciega hacia la entrada: atrás hay cristal en las tres.
    if (!piedra || z < 2 * PISO) {
      g.frente(1.6, A, z + 0.2, z + 2.6, D, NEGRO)
      for (const [t0, t1] of tramos(1.75, A - 0.15, 2))
        g.frente(t0 + 0.05, t1 - 0.05, z + 0.25, z + 1.95, D - 0.03, CRISTAL, Material.vidrio)
    }
    for (const [t0, t1] of tramos(0, A, 2.7))
      g.atras(t0, t1, z + 0.2, z + 2.6, piedra ? F - D : F, CRISTAL, Material.vidrio)
  }
  for (const z of [PISO, 2 * PISO])
    for (const [t0, t1] of tramos(0, A, 2.7)) {
      g.frente(t0, t1, z + 0.2, z + 1.15, 0.05, BARANDAL, Material.vidrio)
      if (piedra || pasillo) g.atras(t0, t1, z + 0.2, z + 1.15, F - 0.05, BARANDAL, Material.vidrio)
    }
  if (!pasillo) g.caja(0.3, 0.3, 0, 0.9, 0.8, 2 * PISO - 0.4, '#d6c6a9', { detalle: true })
  if (pano) {
    g.caja(A - 0.2, -0.5, PISO - 0.4, A + 0.4, 5.4, 3 * PISO + 1.8, '#17181b')
    for (const [t0] of tramos(-0.2, 5.2, 0.9))
      g.costado(t0, t0 + 0.08, PISO - 0.2, 3 * PISO + 1.6, A + 0.4, 1, '#41444c')
  }
  return g.fin(A)
}

/** Medidas del letrero y del almacén de Plaza Zielo, en metros. */
export const ANCHO_DE_TOTEM = 3
export const FONDO_DE_TOTEM = 0.6
export const ANCHO_DE_ALMACEN = 12
export const FONDO_DE_ALMACEN = 9

/** Letrero de Plaza Zielo: tótem alto y oscuro sobre su poste, con las franjas de los rótulos, sin letras. */
function modeloTotem(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_TOTEM
  const F = FONDO_DE_TOTEM
  g.caja(0.3, 0.15, 0, 0.6, F - 0.15, 1.4, '#1d1e20')
  g.caja(0, 0, 1.4, A - 0.4, F, 10.4, '#463d31')
  g.caja(A - 0.4, -0.1, 0, A, F + 0.1, 10.8, '#1d1e20')
  for (const [t0] of tramos(2.4, 10.2, 1.1)) {
    g.frente(0.15, A - 0.55, t0, t0 + 0.09, 0, '#b3aa9a')
    g.atras(0.15, A - 0.55, t0, t0 + 0.09, F, '#b3aa9a')
  }
  return g.fin(A)
}

/** Almacén junto al letrero: una caja lisa de un piso con su rejilla de lamas al frente. */
function modeloAlmacen(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ALMACEN
  g.caja(0, 0, 0, A, FONDO_DE_ALMACEN, 4, '#a89c8a')
  g.frente(0.6, A * 0.55, 0.3, 3.6, 0, '#756a5c', Material.persiana)
  return g.fin(A)
}

/** Medidas de la esquina de Centro Zibatá y del Colegio NWL, en metros. */
export const ANCHO_DE_ESQUINA = 16.2
export const FONDO_DE_ESQUINA = 8
export const ANCHO_DE_NWL = 64
export const FONDO_DE_NWL = 20

/**
 * Esquina de Centro Zibatá (mira a -y, a la avenida): planta baja blanca y arriba la terraza en sombra, con barandal de
 * cristal, dentro de un marco pardo. Sale de las fotos del propietario, sin letras.
 */
function modeloEsquina(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ESQUINA
  const F = FONDO_DE_ESQUINA
  const MARCO = '#7d7460'
  g.caja(0, 0, 0, A, F, 4, BLANCO)
  g.caja(0.6, 1.6, 4, A - 0.6, F, 8.7, '#33343a')
  g.caja(0, 0, 4, 0.6, F, 8.7, MARCO)
  g.caja(0, -0.4, 8.7, A, F, 10.2, MARCO, { azotea: true, colorAzotea: '#9aa690' })
  g.frente(0.6, A, 5.05, 5.2, -0.05, '#cfdce4')
  for (const [t0, t1] of tramos(2, A - 2, 3))
    g.frente(t0 + 0.2, t1 - 0.2, 0.4, 3, 0, VIDRIO, Material.vidrio)
  g.costado(1, F - 1, 0.4, 3, A, 1, VIDRIO, Material.vidrio)
  return g.fin(A)
}

/**
 * Colegio NWL (mira a -y, al patio): cuatro plantas crema sobre una base de piedra, ventanas corridas, la escalera de
 * cristal, el cuerpo alto de techo blanco en +x, un cuerpo bajo con paneles del lado de la plaza (+y), y el techado
 * naranja del patio. Sale de las fotos del propietario, sin letras.
 */
function modeloNwl(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_NWL
  const F = FONDO_DE_NWL
  const CREMA = '#d8d0bb'
  const PIEDRA = '#a8957e'
  const H = 4 * PISO
  const X = A - 20
  const D = F - 6
  const VERDE = '#6f8f5c'
  g.caja(0, 0, 0, X, D, PISO, PIEDRA, { material: Material.piedra })
  g.caja(0, 0, PISO, 8, D, H, CREMA, { azotea: true, colorAzotea: '#c4b8a4' })
  g.caja(8, 0, PISO, X, D, H, CREMA, { azotea: true, colorAzotea: VERDE })
  g.caja(0, D, 0, X, F, PISO + 0.4, '#8f8e8a', { azotea: true, colorAzotea: '#8f8e8a' })
  for (const x of [2, 9, 16, 23, 30, 37])
    g.caja(x, D + 0.8, PISO + 0.4, x + 5, F - 0.8, PISO + 0.8, '#2f3a36', { detalle: true })
  g.caja(X, -3, 0, A, F, PISO, PIEDRA, { material: Material.piedra })
  g.caja(X, -3, PISO, A, F, H + 1.2, CREMA)
  g.caja(X - 0.6, -3.6, H + 1.2, A + 0.6, F + 0.6, H + 2, CREMA, {
    azotea: true,
    colorAzotea: '#eeece6',
  })
  for (const [t0, t1] of tramos(24, 32, 2.5))
    g.frente(t0, t1, 0.2, H - 0.4, -0.1, VIDRIO, Material.vidrio)
  for (const z of [PISO, 2 * PISO, 3 * PISO]) {
    for (const x of [2, 13, 34]) {
      g.frente(x, x + 9, z + 1, z + 2.3, -0.05, VIDRIO, Material.vidrio)
      g.atras(x, x + 9, z + 1, z + 2.3, D + 0.05, VIDRIO, Material.vidrio)
    }
    for (const x of [X + 1.5, X + 11]) {
      g.frente(x, x + 7.5, z + 1, z + 2.3, -3.05, VIDRIO, Material.vidrio)
      g.atras(x, x + 7.5, z + 1, z + 2.3, F + 0.05, VIDRIO, Material.vidrio)
    }
  }
  // El techado naranja del patio central, alto para que se vea la cancha de debajo (conjunto `nwl`).
  g.caja(0, -22, 6.5, 39, -1, 6.9, '#c4684a')
  for (const x of [0, 11, 22, 33.5, 38.7])
    for (const y of [-22, -1.3]) g.caja(x, y, 0, x + 0.3, y + 0.3, 6.5, '#3b3a3d')
  return g.fin(A)
}

/** Medidas de la bahía de Plaza Condesa, en metros: seis forman el edificio. */
export const ANCHO_DE_CONDESA = 14.2
export const FONDO_DE_CONDESA = 14

/**
 * Bahía de Plaza Condesa (mira a -y, a la avenida): una planta de locales bajo un alero oscuro y tres de
 * departamentos, un tramo gris oscuro remetido y otro claro con marco blanco y paños de madera. La de la punta lleva
 * en x = 0 el muro gris con sus cuadros blancos y la estela de la entrada. Sale de las fotos del propietario, sin letras.
 */
function modeloCondesa(punta = false): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CONDESA
  const F = FONDO_DE_CONDESA
  /** Ancho del tramo oscuro. */
  const M = 6
  const MADERA = '#7a5038'
  const AZOTEA = { azotea: true, colorAzotea: '#a4a4a6' }
  g.caja(0, 0, 0, A, F, 4, '#ffe2a8')
  g.caja(0, 0.6, 4, M, F, 13, '#4c4d50', AZOTEA)
  g.caja(M, 0, 4, A, F, 13.4, '#bcb9aa', AZOTEA)
  g.caja(0, -1.1, 3.85, A, 0.6, 4.1, '#3a3a3d')
  for (const [k, [t0, t1]] of tramos(0.3, A - 0.3, 3.4).entries()) {
    g.frente(t0 + 0.9, t1 - 0.9, 3.05, 3.55, -0.03, LETREROS[k % LETREROS.length] as string)
    g.frente(t0 + 0.8, t1 - 0.8, 0.2, 2.7, -0.03, CRISTAL_GRIS, Material.vidrio)
  }
  for (const z of [4.1, 7.1, 10.1]) {
    for (const x of [0.9, 3.8])
      g.frente(x, x + 1.3, z + 0.9, z + 2.3, 0.57, VIDRIO, Material.vidrio)
    g.frente(3.8, 5.1, z, z + 0.9, 0.57, MADERA)
    g.frente(M, A, z, z + 0.55, -0.06, BLANCO)
    g.frente(9.1, 11.1, z + 0.55, z + 3, -0.04, MADERA)
    for (const x of [6.8, 11.3])
      g.frente(x, x + 2.1, z + 0.9, z + 2.4, -0.07, VIDRIO, Material.vidrio)
    for (const x of [1.8, 8, 11])
      g.atras(x, x + 2, z + 0.9, z + 2.3, F + 0.03, VIDRIO, Material.vidrio)
  }
  g.frente(M, A, 12.9, 13.4, -0.06, BLANCO)
  for (const x of [M, A - 0.55]) g.frente(x, x + 0.55, 4.1, 13.4, -0.08, BLANCO)
  if (punta) {
    g.costado(0, F, 0, 13, -0.03, -1, '#a3a6a5')
    for (const [y, z] of [
      [7, 5],
      [2, 9],
    ] as const)
      g.caja(-0.7, y, z, 0, y + 4, z + 3.2, BLANCO)
    g.caja(-1, -5, 0, 0, -4.2, 13.8, BLANCO)
  }
  return g.fin(A, [0, 4.1, 7.1, 10.1])
}

/** Medidas de Walmart Express, de Plaza Loop (el ala y la torre) y del OXXO Biznaga, en metros. */
export const ANCHO_DE_WALMART = 48.1
export const FONDO_DE_WALMART = 43.3
export const ANCHO_DE_LOOP_ALA = 45
export const ANCHO_DE_LOOP_TORRE = 18
export const FONDO_DE_LOOP = 18
export const ANCHO_DE_OXXO_BIZNAGA = 11
export const FONDO_DE_OXXO_BIZNAGA = 14.1

/**
 * Walmart Express (mira a -y, al estacionamiento): un cuerpo gris de unos 9 m con la torre verde en la esquina sur, su
 * ventanal y el pórtico de entrada, los paneles solares del techo, el ala trasera y el salto de la huella, más los
 * postes de luz del estacionamiento. Sin letras ni logos. Sale de las fotos del propietario y de la huella abierta.
 */
function modeloWalmart(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_WALMART
  const F = FONDO_DE_WALMART
  const GRIS = '#8e9093'
  const VERDE = '#3fae49'
  const AZOTEA = { azotea: true, colorAzotea: '#b9bbbd' }
  g.caja(0, 0, 0, A, F, 9, GRIS, AZOTEA)
  // El ala de atrás sale del cuerpo sin montarse en él, un poco más baja, y entra 5 cm en él para no dejar caras pegadas
  // que parpadeen. El saliente de 3,6 m que trae la huella abierta junto a ella se omite: era una escalera de cajas.
  g.caja(9, 43.25, 0, 28.5, 57.4, 8.6, GRIS, AZOTEA)
  g.frente(0, 28, 0, 1.1, -0.03, '#6a6c70')
  // La torre de la esquina, al ras del frente gris y 5 cm más afuera por el frente y el costado, con su ventanal y el pórtico.
  g.caja(28, -0.05, 0, A + 0.05, 22, 12.4, VERDE, AZOTEA)
  g.frente(29.5, A - 1.5, 5.6, 10.8, -0.09, '#3b5a85', Material.vidrio)
  g.costado(2, 18, 5.6, 10.8, A + 0.09, 1, '#3b5a85', Material.vidrio)
  g.frente(35.2, 40.8, 0, 3.8, -0.09, '#2a3340', Material.vidrio)
  g.caja(34, -3.6, 3.9, 42, -0.05, 4.8, VERDE)
  for (const x of [34, 41]) g.caja(x, -3.6, 0, x + 1, -2.6, 3.9, VERDE)
  // Los paneles solares del techo y sus equipos.
  for (const [x0, y0, x1, y1] of [
    [2, 3, 26, 15],
    [2, 18, 26, 30],
    [2, 33, 26, 41],
  ] as const)
    for (let k = 0; k < 3; k++) {
      const h = (y1 - y0) / 3
      g.caja(x0, y0 + k * h + 0.4, 9, x1, y0 + (k + 1) * h - 0.4, 9.4, '#1d2638', { detalle: true })
    }
  for (const [x, y] of [
    [30, 28],
    [38, 30],
    [33, 38],
  ] as const)
    g.caja(x, y, 9, x + 2.4, y + 2.4, 10.2, '#9a9da0', { detalle: true })
  // Los postes de luz del estacionamiento, de frente al edificio.
  for (const [x, y] of [
    [6, -14],
    [24, -14],
    [42, -22],
    [14, -34],
    [32, -34],
  ] as const) {
    g.caja(x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 9, '#8c9298', { detalle: true })
    g.caja(x - 0.9, y - 0.25, 8.8, x + 0.9, y + 0.25, 9.1, '#4a4f55', { detalle: true })
  }
  return g.fin(A)
}

/** Medidas de Plaza Loop: ladrillo gris rosado, voladizo negro y barandales negros. */
const LADRILLO = '#a98d7e'
const NEGRO = '#26282b'

/**
 * El ala de Plaza Loop (mira a -y): dos plantas de ladrillo, escaparates abajo y ventanas arriba, balcón con barandal
 * negro bajo el voladizo oscuro del techo y, sobre el centro, un volumen de concreto. Al frente, la terraza de loseta
 * oscura con su barda negra y el poste con los discos de los locales, lisos. El estacionamiento es subterráneo.
 */
function modeloLoopAla(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_LOOP_ALA
  const F = FONDO_DE_LOOP
  g.caja(0, -7.1, 0, A, -7, 1.2, NEGRO, { material: Material.barandal, detalle: true })
  g.caja(0, 0, 0, A, F, 3.9, LADRILLO)
  g.caja(0, -2.2, 3.9, A, 0, 4.3, NEGRO)
  g.caja(0, 0, 4.3, A, F, 7.4, LADRILLO, { azotea: true, colorAzotea: '#9fa1a3' })
  g.caja(-0.8, -2.6, 7.4, A + 0.8, 1.5, 7.9, '#2a2c30')
  g.caja(0, -2.2, 4.3, A, -2.1, 5.3, NEGRO, { material: Material.barandal, detalle: true })
  for (const [t0, t1] of tramos(0.8, A - 0.8, 3.4)) {
    g.frente(t0 + 0.2, t1 - 0.2, 0.4, 3.3, -0.03, CRISTAL_GRIS, Material.vidrio)
    g.frente(t0 + 0.6, t1 - 0.6, 5, 6.9, -2.15, CRISTAL_GRIS, Material.vidrio)
  }
  g.caja(14, 8, 7.9, 30, F - 1, 10.9, '#a5a7a6', { azotea: true })
  // El portal del estacionamiento subterráneo, en la pared del extremo donde baja la rampa: hueco oscuro con dintel y cenefa.
  g.costado(4.1, 12.3, 0, 3.1, 0, -1, '#141517')
  g.costado(3.9, 12.5, 3.1, 3.7, 0, -1, '#3a3d40')
  // El poste de los locales: discos lisos, de dos en dos.
  g.caja(7.8, -9.2, 0, 8.2, -8.8, 13, '#222428')
  const DISCOS = [
    '#f1ede3',
    '#e3d6a0',
    '#d9d9dd',
    '#c9382f',
    '#2b2d31',
    '#f1ede3',
    '#e3d6a0',
    '#d9d9dd',
  ]
  for (const [k, color] of DISCOS.entries()) {
    const x = k % 2 ? 8.2 : 6.6
    const z = 3.2 + 1.5 * Math.floor(k / 2)
    g.caja(x - 0.1, -9.15, z, x + 1.5, -8.85, z + 1.4, color, { detalle: true })
  }
  return g.fin(A)
}

/** La torre de Plaza Loop: tres plantas de ladrillo con ventanas de lona oscura, escaparate al frente y remate de concreto. */
function modeloLoopTorre(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_LOOP_TORRE
  const F = FONDO_DE_LOOP
  g.caja(0, 0, 0, A, F, 11.6, LADRILLO)
  g.caja(-0.3, -0.3, 11.6, A + 0.3, F + 0.3, 12, '#8f7466', { azotea: true })
  g.frente(2, A - 2, 0.4, 3.3, -0.03, CRISTAL_GRIS, Material.vidrio)
  for (const z of [4.8, 8.3])
    for (const x of [2.2, 10.2]) g.frente(x, x + 5.6, z, z + 2.6, -0.03, '#1f2023')
  g.caja(2, 6, 12, 12, F, 14.5, '#a5a7a6', { azotea: true })
  return g.fin(A)
}

/** El OXXO Biznaga (mira a -y, a su estacionamiento): muro color arena, paneles rojos arriba, franja amarilla y cristal. Sin letras. */
function modeloOxxoBiznaga(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_OXXO_BIZNAGA
  const F = FONDO_DE_OXXO_BIZNAGA
  g.caja(0, 0, 0, A, F, 4.4, '#cdb792', { azotea: true, colorAzotea: '#b9b4aa' })
  g.frente(0, A, 3, 4.4, -0.03, '#c8232c')
  g.frente(0, A, 2.7, 3, -0.04, '#f0b323')
  g.frente(0.8, A - 0.8, 0.3, 2.6, -0.05, '#2a3037', Material.vidrio)
  g.caja(2, 6, 4.4, 5, 9, 5.4, '#9a9da0', { detalle: true })
  return g.fin(A)
}

/** Medidas del Asturiano Ceiba, en metros (estimadas: el frente se ve en fotos, el largo no). */
export const ANCHO_DE_ASTURIANO_CEIBA = 17
export const FONDO_DE_ASTURIANO_CEIBA = 8.5

/**
 * El Asturiano de Ceiba (mira a -y, a la calle): una planta de muro gris claro, cornisa con la franja verde lima, ventanales
 * de cristal esmerilado con marco blanco, la puerta al centro con sus escalones, un refrigerador de marco azul a la derecha y
 * el lienzo gris cerrado al final, y al frente una banqueta de adoquín con jardineras de agave. Los rótulos son bloques lisos
 * de color, sin letras.
 */
function modeloAsturianoCeiba(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ASTURIANO_CEIBA
  const F = FONDO_DE_ASTURIANO_CEIBA
  const MURO = '#c4c7c9'
  const VERDE = '#7ab83c'
  const FROSTED = '#8f9ba1'
  g.caja(0, 0, 0, A, F, 4, MURO)
  g.caja(-0.15, -0.15, 4, A + 0.15, F + 0.15, 4.4, '#dcdddd', {
    azotea: true,
    colorAzotea: '#b9b9b6',
  })
  // La franja verde de la cornisa, a ambos lados de los rótulos, y los dos bloques de color sobre la puerta.
  g.frente(0, 5.5, 3.05, 3.7, -0.04, VERDE)
  g.frente(11.9, 14.8, 3.05, 3.7, -0.04, VERDE)
  g.frente(5.7, 7.7, 3.05, 3.95, -0.05, '#1f4fb3')
  g.frente(9.7, 11.7, 3.05, 3.95, -0.05, '#d4302f')
  // Ventanales de la izquierda, la puerta, el refrigerador de la derecha y el muro cerrado.
  for (const [t0, t1] of tramos(0.4, 7.2, 2.2))
    g.frente(t0 + 0.06, t1 - 0.06, 0.4, 2.9, -0.03, FROSTED, Material.vidrio)
  g.frente(7.7, 9.7, 0, 2.7, -0.04, '#33414a', Material.vidrio)
  g.caja(7.5, -0.9, 0, 9.9, 0, 0.3, '#d6d6d2')
  for (const [t0, t1] of tramos(10.2, 14.6, 1.5))
    g.frente(t0 + 0.06, t1 - 0.06, 0.4, 2.9, -0.03, '#4d86b5', Material.vidrio)
  g.frente(14.9, A - 0.2, 0.3, 3.3, -0.03, '#a6a9ac')
  // La banqueta de adoquín y las jardineras de agave.
  g.suelo(-0.5, -2.2, A + 0.5, 0, 0.04, '#b6b2ab', Material.adoquin)
  for (const [desde, hasta] of [
    [0.3, 7.2],
    [10.2, 16.7],
  ] as const) {
    g.suelo(desde, -1, hasta, -0.35, 0.06, '#8a7358')
    for (let x = desde + 0.6; x < hasta; x += 1.3) g.planta(x, -0.68, 'maguey', 0.45)
  }
  g.caja(3, 2.5, 4.4, 5.2, 4.7, 5.2, '#9a9da0', { detalle: true })
  return g.fin(A)
}

/** Medidas de las tres piezas del Colegio Altus, en metros (de su huella abierta, el ala recortada antes de la calle). */
export const ANCHO_DE_ALTUS_BLOQUE = 36
export const FONDO_DE_ALTUS_BLOQUE = 18.9
export const ANCHO_DE_ALTUS_ALA = 20.5
export const FONDO_DE_ALTUS_ALA = 12.5
export const ANCHO_DE_ALTUS_CUERPO = 12
export const FONDO_DE_ALTUS_CUERPO = 8.1

const ALTUS_MURO = '#f2f1ec'
const ALTUS_TEJA = '#b4543b'
const ALTUS_VENTANA = '#39424a'

/**
 * Lo que comparten las tres piezas del Colegio Altus: dos plantas de muro blanco, la baja abierta (cristal al fondo y
 * columnas) y la alta con su hilera de ventanas, y el techo de teja roja. `abierta` es el frente, a -y.
 */
function plantasDeAltus(g: Malla, A: number, F: number, paso: number, techo: string): void {
  g.caja(0, 0, 3.2, A, F, 6.6, ALTUS_MURO, { azotea: true, colorAzotea: techo })
  g.caja(0.3, 2.2, 0, A - 0.3, F - 0.3, 3.25, ALTUS_MURO)
  g.frente(0.6, A - 0.6, 0.2, 3, 2.15, ALTUS_VENTANA, Material.vidrio)
  for (const [x0] of tramos(0, A, paso)) g.caja(x0 + 0.1, 0.2, 0, x0 + 0.5, 0.6, 3.25, ALTUS_MURO)
  g.caja(A - 0.5, 0.2, 0, A - 0.1, 0.6, 3.25, ALTUS_MURO)
  for (const [x0, x1] of tramos(1, A - 1, 3))
    g.frente(x0 + 0.4, x1 - 0.4, 3.9, 5.6, -0.04, ALTUS_VENTANA, Material.vidrio)
}

/**
 * El bloque principal del Colegio Altus (mira a -y, al jardín y a las canchas): dos plantas de muro blanco, techo de teja,
 * la pared de atrás casi ciega y el costado de las canchas con sus pocas ventanas. Sin letras ni logos.
 */
function modeloAltusBloque(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ALTUS_BLOQUE
  const F = FONDO_DE_ALTUS_BLOQUE
  plantasDeAltus(g, A, F, 4.5, ALTUS_TEJA)
  for (const [y0, y1] of tramos(2, F - 2, 4.2))
    g.costado(y0 + 0.5, y1 - 0.5, 3.9, 5.6, A + 0.04, 1, ALTUS_VENTANA, Material.vidrio)
  for (const [x0, x1] of tramos(2, A - 2, 6))
    g.atras(x0 + 1, x1 - 1, 4.2, 5.2, F + 0.04, ALTUS_VENTANA, Material.vidrio)
  g.caja(6, 6, 6.6, 10, 10, 7.6, '#9a9da0', { detalle: true })
  return g.fin(A)
}

/**
 * El ala del Colegio Altus que da a la calle, con la caseta de acceso y el paso techado de color rosa que baja hasta
 * ella, y el muro blanco que acompaña la banqueta. Sin letras ni logos.
 */
function modeloAltusAla(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ALTUS_ALA
  const F = FONDO_DE_ALTUS_ALA
  plantasDeAltus(g, A, F, 4.1, '#c2705a')
  // El paso techado hasta la caseta, y la caseta de cristal verde.
  g.caja(13.2, -8.2, 2.9, 17, -0.1, 3.2, '#e8a2a6', { azotea: true, colorAzotea: '#e8a2a6' })
  for (const x of [13.2, 16.6])
    for (const y of [-8.2, -4, -0.6])
      g.caja(x, y, 0, x + 0.25, y + 0.25, 2.95, '#d9d6d0', { detalle: true })
  g.caja(18.4, -8.4, 0, 20.4, -6.2, 2.5, '#e9e6df', { azotea: true, colorAzotea: '#cfd0cf' })
  g.frente(18.7, 20.1, 0.9, 2.3, -8.44, '#4f7a58', Material.vidrio)
  // El muro blanco bajo, con su barandal, a lo largo de la banqueta.
  g.caja(0, -2.4, 0, 12.4, -2, 1.1, ALTUS_MURO)
  g.caja(0, -2.3, 1.1, 12.4, -2.1, 1.2, '#cfd2d4', { detalle: true })
  return g.fin(A)
}

/** El cuerpo de dos plantas que une el ala con el bloque principal, de frente al poniente. */
function modeloAltusCuerpo(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ALTUS_CUERPO
  const F = FONDO_DE_ALTUS_CUERPO
  g.caja(0, 0, 0, A, F, 6.6, ALTUS_MURO, { azotea: true, colorAzotea: '#c2705a' })
  for (const [x0, x1] of tramos(1.5, A - 1.5, 3.6))
    for (const z of [1.1, 4.3])
      g.frente(x0 + 0.5, x1 - 0.5, z, z + 1.5, -0.04, ALTUS_VENTANA, Material.vidrio)
  return g.fin(A)
}

/** Medidas de las piezas de MOL Pitahaya, en metros: la bahía (de unos 7,4 m) y el fondo de cada variante. */
export const ANCHO_DE_MOL = 7.4
export const FONDO_DE_MOL_TORRE = 35
export const FONDO_DE_MOL_ALA = 20
export const ANCHO_DE_MOL_CUNA = 23.7
export const FONDO_DE_MOL_CUNA = 20.3
export const ANCHO_DE_MOL_DIAGONAL = 14.1
export const FONDO_DE_MOL_DIAGONAL = 34.2
export const ANCHO_DE_MOL_EXTREMO = 12.5
export const FONDO_DE_MOL_EXTREMO = 11

const MOL_MURO = '#b86f42'
const MOL_CORNISA = '#c98a4e'
const MOL_TERRAZA = '#c0703f'
const MOL_MARCO = '#3b3e45'
const MOL_ARCADA = 2.4

/**
 * El podio de MOL (mira a -y): un nivel comercial de doble altura (2 pisos) con su arcada de columnas y el vidrio al fondo,
 * bajo una cornisa corrida, y su azotea convertida en terraza con jardinera. Con `torre`, encima van cinco niveles de
 * departamentos de muro terracota, con balcón corrido de barandal de cristal, dos ventanas por bahía y aletas, retranqueados
 * un quinto del fondo para que la terraza y la cornisa se vean desde la calle. Sin letras, rótulos ni logos.
 */
function modeloMol(F: number, torre: boolean): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_MOL
  const H = 2 * PISO
  // Las azoteas son una losa lisa aparte: la de cada caja trae su propia sombra de parapeto y rayaría la corrida de bahías.
  g.caja(0, MOL_ARCADA, 0, A, F, H - 0.05, MOL_MURO)
  g.caja(0, MOL_ARCADA, H - 0.05, A, F, H, MOL_TERRAZA)
  g.caja(0, 0, H - 1, A, MOL_ARCADA, H, MOL_CORNISA)
  g.caja(0, 0, H - 0.05, A, MOL_ARCADA, H, MOL_TERRAZA)
  // Antepechos solo al frente y atrás: uno por bahía dejaría costuras cada 7 m en una azotea corrida.
  g.caja(0, 0, H, A, 0.2, H + 0.45, MOL_CORNISA)
  if (!torre) g.caja(0, F - 0.2, H, A, F, H + 0.45, MOL_CORNISA)
  for (const x of [0, A - 0.3]) g.caja(x, 0.2, 0, x + 0.3, 0.5, H - 1, '#d8d3c8')
  g.frente(0.4, A - 0.4, 0.3, H - 1.3, MOL_ARCADA, MOL_MARCO)
  g.frente(0.55, A / 2 - 0.05, 0.45, H - 1.45, MOL_ARCADA - 0.03, VIDRIO, Material.vidrio)
  g.frente(A / 2 + 0.05, A - 0.55, 0.45, H - 1.45, MOL_ARCADA - 0.03, VIDRIO, Material.vidrio)
  g.caja(0.3, MOL_ARCADA + 0.3, H, A - 0.3, MOL_ARCADA + 1.2, H + 0.3, '#9b9488', {
    detalle: true,
  })
  for (let x = 1; x < A - 0.6; x += 1.4) g.planta(x, MOL_ARCADA + 0.75, 'salvia', 0.45, H + 0.3)
  if (!torre) return g.fin(A)
  const T = F * 0.2
  const Z = H + 5 * PISO
  g.caja(0, T, H, A, F, Z - 0.05, MOL_MURO)
  g.caja(0, T, Z - 0.05, A, F, Z, '#bdb8ae')
  for (const y of [T, F - 0.2]) g.caja(0, y, Z, A, y + 0.2, Z + 0.45, MOL_CORNISA)
  g.caja(A / 2 - 0.2, T - 0.5, H, A / 2 + 0.2, T, Z, '#a65f37', { detalle: true })
  for (let k = 0; k < 5; k++) {
    const z = H + k * PISO
    g.caja(0, T - 1.4, z, A, T, z + 0.28, '#d9d3c6', { detalle: true })
    g.frente(0.1, A - 0.1, z + 0.28, z + 1.2, T - 1.4, '#b9cfdc', Material.vidrio)
    for (const x0 of [0, A / 2]) {
      g.frente(x0 + 0.75, x0 + A / 2 - 0.75, z + 0.4, z + 2.6, T, MOL_MARCO)
      g.frente(x0 + 0.9, x0 + A / 2 - 0.9, z + 0.55, z + 2.45, T - 0.03, VIDRIO, Material.vidrio)
    }
    g.atras(1, A - 1, z + 0.8, z + 2.4, F, MOL_MARCO)
    for (const [x, lado] of [
      [0, -1],
      [A, 1],
    ] as const)
      for (const [y0, y1] of tramos(T + 2, F - 2, 4))
        g.costado(y0 + 0.6, y1 - 0.6, z + 0.7, z + 2.3, x, lado, MOL_MARCO)
  }
  g.caja(1.5, F - 8, Z, 4, F - 5.5, Z + 1.2, '#9a9da0', { detalle: true })
  return g.fin(A)
}

/** Cristal corrido con su marco sobre un muro (de `p` a `q`, antihorario) del podio, ligeramente adelantado. */
function molCristal(
  g: Malla,
  p: readonly [number, number],
  q: readonly [number, number],
  H: number,
): void {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1])
  const [ux, uy] = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]
  for (const [d0, d1, z0, z1, c, m] of [
    [1.2, L - 1.2, 0.35, H - 0.5, MOL_MARCO, 0],
    [1.4, L - 1.4, 0.55, H - 0.7, VIDRIO, Material.vidrio],
  ] as const) {
    const o = m ? 0.06 : 0.04
    const en = (d: number, z: number): V3 => [p[0] + d * ux + uy * o, p[1] + d * uy - ux * o, z]
    g.plano([en(d0, z0), en(d1, z0), en(d1, z1), en(d0, z1)], [uy, -ux, 0], c, m, [
      d1 - d0,
      z1 - z0,
    ])
  }
}

/**
 * El cuerpo de departamentos junto a la cuña: un trapecio cuya cara sur sigue la misma diagonal que la hipotenusa de la
 * cuña (una sola fachada recta hasta el extremo), con el podio de dos pisos y cinco de vivienda retranqueados tres
 * metros sobre esa cara.
 */
function modeloMolDiagonal(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_MOL_DIAGONAL
  const F = FONDO_DE_MOL_DIAGONAL
  const H = 2 * PISO
  const Z = H + 5 * PISO
  const podio: readonly (readonly [number, number])[] = [
    [0, 0],
    [A, 12.1],
    [A, 25.5],
    [7.5, F],
    [0, F],
  ]
  const torre: readonly (readonly [number, number])[] = [
    [0, 3.95],
    [A, 16],
    [A, 25.5],
    [7.5, F],
    [0, F],
  ]
  g.prisma(podio, 0, H, MOL_MURO, MOL_TERRAZA)
  molCristal(g, [0, 0], [A, 12.1], H)
  g.prisma(torre, H, Z, MOL_MURO, '#bdb8ae')
  // Balcón corrido con su barandal de cristal en cada piso de la cara diagonal, y las ventanas de las caras vistas.
  const L = Math.hypot(A, 12.1)
  const [ux, uy] = [A / L, 12.1 / L]
  const fuera = (x: number, y: number, d: number, z: number): V3 => [x + uy * d, y - ux * d, z]
  for (let k = 0; k < 5; k++) {
    const z = H + k * PISO
    const [x0, y0] = [0, 3.95]
    const largo = Math.hypot(A, 16 - 3.95)
    g.plano(
      [
        fuera(x0, y0, 0, z + 0.15),
        fuera(A, 16, 0, z + 0.15),
        fuera(A, 16, 1.4, z + 0.15),
        fuera(x0, y0, 1.4, z + 0.15),
      ],
      [0, 0, 1],
      MOL_CORNISA,
      0,
      [largo, 1.4],
    )
    g.plano(
      [
        fuera(x0, y0, 1.4, z + 0.15),
        fuera(A, 16, 1.4, z + 0.15),
        fuera(A, 16, 1.4, z + 1.2),
        fuera(x0, y0, 1.4, z + 1.2),
      ],
      [uy, -ux, 0],
      '#b9cfdc',
      Material.vidrio,
      [largo, 1.05],
    )
  }
  const caras = [torre.slice(1, 3), torre.slice(2, 4), torre.slice(3, 5)] as const
  for (const [p, q] of caras) {
    const [px, py] = p as readonly [number, number]
    const [qx, qy] = q as readonly [number, number]
    const l = Math.hypot(qx - px, qy - py)
    const [dx, dy] = [(qx - px) / l, (qy - py) / l]
    for (let k = 0; k < 5; k++)
      for (let d = 1.2; d + 1.9 < l; d += 3.7) {
        const z = H + k * PISO + 0.9
        const en = (e: number, h: number): V3 => [
          px + e * dx + dy * 0.04,
          py + e * dy - dx * 0.04,
          h,
        ]
        g.plano(
          [en(d, z), en(d + 1.9, z), en(d + 1.9, z + 1.4), en(d, z + 1.4)],
          [dy, -dx, 0],
          MOL_MARCO,
          0,
          [1.9, 1.4],
        )
      }
  }
  return g.fin(A)
}

/**
 * La cuña del frente: un triángulo rectángulo (ángulo recto en la esquina trasera de la entrada) de dos pisos y tejado
 * a cuatro aguas de teja. Su cateto largo corre con el frente del cuerpo principal y la hipotenusa da a la avenida.
 */
function modeloMolCuna(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_MOL_CUNA
  const F = FONDO_DE_MOL_CUNA
  const H = 2 * PISO
  const T: readonly (readonly [number, number])[] = [
    [0, 0],
    [A, F],
    [0, F],
  ]
  g.prisma(T, 0, H, MOL_MURO)
  g.tejado(T, H, H + 2, MOL_TERRAZA)
  molCristal(g, [0, 0], [A, F], H)
  return g.fin(A)
}

/**
 * El extremo de MOL (mira a -y, hacia el oriente): un muro de basalto oscuro de toda la altura del podio y, junto a él, la
 * arcada con su vidrio corrido, bajo la misma cornisa. Sin letras ni logos.
 */
function modeloMolExtremo(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_MOL_EXTREMO
  const F = FONDO_DE_MOL_EXTREMO
  const H = 2 * PISO
  g.caja(0, 0, 0, 5.2, F, H + 0.6, '#47474b', {
    material: Material.piedra,
    azotea: true,
    colorAzotea: MOL_TERRAZA,
  })
  g.caja(5.2, MOL_ARCADA, 0, A, F, H, MOL_MURO, {
    azotea: true,
    colorAzotea: MOL_TERRAZA,
    borde: true,
    colorBorde: MOL_CORNISA,
  })
  g.caja(5.2, 0, H - 1, A, MOL_ARCADA, H, MOL_CORNISA, { azotea: true, colorAzotea: MOL_TERRAZA })
  g.caja(A - 0.3, 0.2, 0, A, 0.5, H - 1, '#d8d3c8')
  g.frente(5.5, A - 0.4, 0.3, H - 1.3, MOL_ARCADA, MOL_MARCO)
  g.frente(5.65, A - 0.55, 0.45, H - 1.45, MOL_ARCADA - 0.03, VIDRIO, Material.vidrio)
  return g.fin(A)
}

/** Medidas de las piezas de PickSpot, en metros. */
export const ANCHO_DE_ENTRADA_PICKSPOT = 27.7
export const ANCHO_DE_FOODTRUCK = 6
export const FONDO_DE_FOODTRUCK = 2.4

/**
 * La entrada de PickSpot: dos contenedores azules con el paso en medio y, detrás, lo que cierra las canchas (malla verde
 * hacia el baldío y los foodtrucks, barda blanca hacia la calle), sus redes y los postes de luz.
 */
function modeloEntradaPickspot(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ENTRADA_PICKSPOT
  const F = FONDO_DE_FOODTRUCK
  const MALLA = '#3f6b4a'
  const HIERRO = '#3b3a3d'
  for (const x0 of [0, A - 12.2]) {
    g.caja(x0, 0, 0, x0 + 12.2, F, 0.4, '#6b4a30')
    g.caja(x0, 0, 0.4, x0 + 12.2, F, 3, '#1f8ae0', { azotea: true, colorAzotea: '#3d7db5' })
    for (let x = x0 + 0.5; x < x0 + 11.7; x += 0.9) {
      g.frente(x, x + 0.25, 0.55, 2.85, -0.02, '#1670bd')
      g.atras(x, x + 0.25, 0.55, 2.85, F + 0.02, '#1670bd')
    }
  }
  // De la entrada (y = 5) al fondo de las canchas (y = 46).
  g.caja(-0.8, 5, 0, -0.65, 46, 1.8, MALLA)
  g.caja(-0.65, 45.85, 0, 25.8, 46, 1.8, MALLA)
  g.caja(25.8, 5, 0, 26, 46, 2, BLANCO)
  for (const x of [-0.8, 25.8])
    for (const y of [5, 25.5, 45.8]) {
      g.caja(x, y, 0, x + 0.18, y + 0.18, 6.8, HIERRO)
      g.caja(x - 0.1, y - 0.2, 6.8, x + 0.3, y + 0.4, 7, '#e9e4d8')
    }
  // Las redes, a la mitad de cada cancha.
  for (const x of [2.9, 15.3])
    for (const y of [16.7, 34.1]) g.caja(x, y - 0.04, 0.1, x + 6.3, y + 0.04, 0.9, HIERRO)
  return g.fin(A)
}

/** Mesa con su sombrilla, delante de un foodtruck. */
function mesaConSombrilla(g: Malla, x: number, y: number, color: string): void {
  g.caja(x - 0.6, y - 0.4, 0.7, x + 0.6, y + 0.4, 0.8, '#6b4a30')
  g.caja(x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 2.3, '#3b3a3d')
  g.caja(x - 1, y - 1, 2.3, x + 1, y + 1, 2.45, color)
}

/**
 * Foodtruck (mira a -y, donde atiende). El 1 es Trompochtitlán: negro, con toldo naranja y una terraza con sombrilla
 * encima. El otro es un remolque blanco con paneles en el techo. Sale de las fotos del propietario, sin letras.
 */
function modeloFoodtruck(trompo = false): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_FOODTRUCK
  const F = FONDO_DE_FOODTRUCK
  const NARANJA = '#e8652a'
  const HIERRO = '#2b2a2f'
  g.caja(0, 0, 0.6, A, F, 2.9, trompo ? '#26252a' : BLANCO, { azotea: true })
  for (const x of [3.3, 4.4]) g.caja(x, -0.08, 0, x + 0.8, F + 0.08, 0.75, '#1a1a1d')
  g.frente(0.5, 3.1, 1.5, 2.3, -0.02, '#ffe2ae')
  g.frente(3.5, 5.5, 1.5, 2.3, -0.02, CRISTAL_GRIS, Material.vidrio)
  g.caja(0.2, -1, 2.45, trompo ? A - 0.2 : 3.4, 0, 2.55, trompo ? NARANJA : '#d9534a')
  if (trompo) {
    for (const x of [0, 2, 4, A - 0.08]) g.caja(x, 0, 2.9, x + 0.08, 0.08, 3.9, HIERRO)
    g.caja(0, 0, 3.85, A, 0.08, 3.95, HIERRO)
    g.caja(2.95, 1.15, 2.9, 3.05, 1.25, 4.9, HIERRO)
    g.caja(1.8, 0, 4.9, 4.2, 2.4, 5.1, NARANJA)
  } else {
    g.frente(0, A, 2.55, 2.9, -0.03, '#6a4030')
    for (const x of [0.3, 2.3, 4.3])
      g.caja(x, 0.3, 3.05, x + 1.4, F - 0.3, 3.15, '#22262c', { detalle: true })
  }
  mesaConSombrilla(g, 1.5, -3.2, trompo ? NARANJA : '#e9e4d8')
  return g.fin(A)
}

/** Medidas de la sucursal bancaria, en metros. */
export const ANCHO_DE_BANCO = 14.6
export const FONDO_DE_BANCO = 18

/**
 * Sucursal bancaria (mira a -y, a la avenida): un piso alto y blanco con franja azul y ventanales en las dos caras de
 * la esquina de +x, y el tótem azul en la otra punta. Sale de la foto del propietario, sin letras.
 */
function modeloBanco(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_BANCO
  const F = FONDO_DE_BANCO
  const AZUL = '#1f3f73'
  g.caja(0, 0, 0, A, F, 6, BLANCO, { azotea: true })
  g.frente(1, 14, 4, 5.5, -0.1, AZUL)
  g.costado(1, 15, 4, 5.5, A + 0.1, 1, AZUL)
  for (const t of [2, 7, 9.5, 12]) g.frente(t, t + 2, 0, 3.5, 0, VIDRIO, Material.vidrio)
  for (const t of [1, 3, 7, 9.5, 12]) g.costado(t, t + 2, 0, 3.5, A, 1, VIDRIO, Material.vidrio)
  g.caja(-1, 0, 0, 0, 1, 9, AZUL)
  return g.fin(A)
}

/** Medidas del modelo de H-E-B, en metros: su frente de norte a sur y su fondo. */
export const ANCHO_DE_HEB = 106
export const FONDO_DE_HEB = 82

/** Los bloques de paneles de la azotea de H-E-B: [x0, x1, y0, y1]. */
const BLOQUES_DE_PANELES = [
  [4, 24, 26, 77],
  [27, 52, 12, 43],
  [27, 45, 47, 77],
  [55, 80, 12, 29],
  [55, 80, 33, 77],
  [83, 102, 12, 54],
  [83, 95, 62, 77],
] as const
const EQUIPOS_DE_AZOTEA = [
  [14, 5],
  [36, 5],
  [58, 5],
  [80, 5],
  [8, 16],
  [17, 18],
  [47, 60],
  [97, 66],
] as const

/**
 * H-E-B (mira a -y, hacia su estacionamiento; x = 0 es el extremo sur): nave blanca de 9 m con dos portadas cafés más
 * altas, el pilón turquesa de la esquina, el marco y el toldo turquesas, la azotea con paneles solares y atrás el
 * tinaco rojo. Sale de las fotos del propietario, sin logos ni rótulos.
 */
function modeloHeb(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_HEB
  const F = FONDO_DE_HEB
  const CAFE = '#8a6248'
  const TURQUESA = '#2fb8c6'
  const OSCURO = '#2d2f34'
  g.caja(0, 0, 0, A, F, 9, '#ece9e2', {
    azotea: true,
    colorAzotea: '#e2e0da',
    borde: true,
    colorBorde: '#3b3a3d',
  })
  for (const [x0, x1] of [
    [18, 41],
    [82, 98],
  ] as const) {
    g.caja(x0, -0.6, 3.8, x1, 4, 12, CAFE, { azotea: true })
    g.frente(x0 + 1, x1 - 1, 0.2, 3.2, 0, CRISTAL_GRIS, Material.vidrio)
    g.caja(x0, -2.6, 3.4, x1, 0, 3.8, '#c3c6ca', { detalle: true })
    for (const x of [x0, (x0 + x1) / 2 - 0.5, x1 - 1])
      g.caja(x, -0.4, 0, x + 1, 0, 3.4, '#a58f79', { material: Material.piedra, detalle: true })
  }
  // Entre las portadas: la hilera de ventanas y el toldo de Pick&Go.
  for (const [t0, t1] of tramos(44, 68, 3)) g.frente(t0 + 0.4, t1 - 0.4, 5.8, 6.9, 0, OSCURO)
  g.frente(43, 68, 0.2, 3.2, 0, '#a07a68')
  g.caja(42, -3, 3.4, 69, 0, 4.3, TURQUESA, { azotea: true, colorAzotea: '#dfe3e4' })
  g.caja(70, -0.8, 4.3, 81.5, 0, 10.4, TURQUESA, { azotea: true })
  g.frente(71.3, 80.2, 5.4, 9.4, -0.8, '#f6f5f1')
  // El pilón de la esquina sur, que es lo que se ve llegando por la avenida.
  g.caja(0, -1.2, 0, 4.5, 2.5, 13.5, TURQUESA, { azotea: true })
  g.costado(3, F - 1, 0, 2.4, 0, -1, '#9c7b68')
  // Los paneles miran al sur (x = 0), así que cada fila corre hacia el fondo. Van en bloques; los huecos son
  // pasillos y equipos, y la franja del frente queda libre. La cuadrícula del adoquín dibuja los módulos.
  for (const [x0, x1, y0, y1] of BLOQUES_DE_PANELES)
    for (let x = x0; x + 2.2 <= x1; x += 3.5)
      g.suelo(x, y0, x + 2.2, y1, 9.25, '#47587c', Material.adoquin)
  for (const [x, y] of EQUIPOS_DE_AZOTEA)
    g.caja(x, y, 9, x + 3.5, y + 3.5, 10.2, '#c4c5c2', { detalle: true })
  g.caja(28, F + 1, 0, 34, F + 7, 11, '#b5433a', { azotea: true, detalle: true })
  return g.fin(A)
}

/** Medidas de Intercepta y de la planta de tratamiento vecina, en metros. */
export const ANCHO_DE_ENTRADA_INTERCEPTA = 21
export const FONDO_DE_ENTRADA_INTERCEPTA = 0.9
export const ANCHO_DE_POSTE_INTERCEPTA = 0.5
export const FONDO_DE_POSTE_INTERCEPTA = 1.5
export const ANCHO_DE_CLUB_INTERCEPTA = 6.9
export const FONDO_DE_CLUB_INTERCEPTA = 10.1
export const ANCHO_DE_REACTOR = 18
export const FONDO_DE_REACTOR = 36.5
export const ANCHO_DE_CLARIFICADOR = 11
export const FONDO_DE_CLARIFICADOR = 11
export const ANCHO_DE_CASETA_PLANTA = 8.4
export const ANCHO_DE_MURO_INTERCEPTA = 10
export const FONDO_DE_CASETA_PLANTA = 7

const PLANTA_CONCRETO = '#a9a9a3'
const PLANTA_AGUA = '#4f7f86'
const PLANTA_AMARILLO = '#e0c23a'

/**
 * La entrada de Intercepta (mira a -y, a la calle): un muro de bloque de piedra y, a la derecha, el portón de marco
 * negro con malla. Sale de la foto del propietario; los rótulos que lleva no se dibujan.
 */
function modeloEntradaIntercepta(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ENTRADA_INTERCEPTA
  const F = FONDO_DE_ENTRADA_INTERCEPTA
  const NEGRO = '#26272a'
  const bloque = { material: Material.piedra, azotea: true, colorAzotea: '#8f8576' }
  g.caja(0, 0, 0, 12, F, 3.2, '#a99c88', bloque)
  g.caja(17, 0, 0, A, F, 3.2, '#a99c88', bloque)
  for (const x of [12, 16.8]) g.caja(x, 0, 0, x + 0.2, F, 3.5, NEGRO)
  g.caja(12, 0, 3.2, 17, F, 3.5, NEGRO)
  for (const [x0, x1] of [
    [12.2, 13.7],
    [15.3, 16.8],
  ] as const) {
    g.frente(x0, x1, 0.15, 3.2, F * 0.5, '#3a3b3f', Material.barandal)
    g.caja(x0, 0, 1.6, x1, F, 1.68, NEGRO, { detalle: true })
  }
  return g.fin(A)
}

/** Tramo liso del muro de bloque que rodea Intercepta (mira a -y, hacia afuera), con el mismo remate que el de la entrada. */
function modeloMuroIntercepta(): ModeloCasa {
  const g = new Malla()
  g.caja(0, 0, 0, ANCHO_DE_MURO_INTERCEPTA, FONDO_DE_ENTRADA_INTERCEPTA, 3.2, '#a99c88', {
    material: Material.piedra,
    azotea: true,
    colorAzotea: '#8f8576',
  })
  g.caja(
    -0.05,
    -0.05,
    3.2,
    ANCHO_DE_MURO_INTERCEPTA + 0.05,
    FONDO_DE_ENTRADA_INTERCEPTA + 0.05,
    3.3,
    '#8f8576',
    {
      detalle: true,
    },
  )
  return g.fin(ANCHO_DE_MURO_INTERCEPTA)
}

/**
 * Poste de luz de las canchas (mira a -y; el brazo se curva hacia +y, sobre la cancha): verde lima, con la lámpara
 * oscura al final. Sale de las fotos del propietario.
 */
function modeloPosteIntercepta(): ModeloCasa {
  const g = new Malla()
  const LIMA = '#9ccd3b'
  g.caja(0.17, 0.17, 0, 0.33, 0.33, 7.4, LIMA)
  g.caja(0.17, 0.17, 7, 0.33, 0.55, 7.9, LIMA, { detalle: true })
  g.caja(0.17, 0.5, 7.7, 0.33, 1.1, 8.4, LIMA, { detalle: true })
  g.caja(0.17, 1.05, 8.2, 0.33, 1.45, 8.55, LIMA, { detalle: true })
  g.caja(-0.1, 1.1, 7.95, 0.6, 1.5, 8.2, '#2c2d31', { detalle: true })
  return g.fin(ANCHO_DE_POSTE_INTERCEPTA)
}

/**
 * El club de Intercepta (mira a -y, hacia las canchas): un cuerpo claro con tejado terracota a cuatro aguas, ventanales
 * y una pérgola al frente. Es una estimación: la huella la dio la caseta que ya estaba dibujada.
 */
function modeloClubIntercepta(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CLUB_INTERCEPTA
  const F = FONDO_DE_CLUB_INTERCEPTA
  const H = 3.4
  g.caja(0, 0, 0, A, F, H, '#e9e1d1')
  g.tejado(
    [
      [-0.4, -0.4],
      [A + 0.4, -0.4],
      [A + 0.4, F + 0.4],
      [-0.4, F + 0.4],
    ],
    H,
    H + 1.6,
    '#b0502e',
  )
  g.frente(0.6, 2.8, 0.9, 2.5, -0.02, VIDRIO, Material.vidrio)
  g.frente(3.4, 4.6, 0, 2.3, -0.02, '#4a3326', Material.madera)
  g.frente(5.0, 6.3, 0.9, 2.5, -0.02, VIDRIO, Material.vidrio)
  g.caja(0.2, -2.5, 2.6, A - 0.2, -0.1, 2.75, '#4a3a2c', {
    material: Material.pergola,
    detalle: true,
  })
  for (const x of [0.3, A - 0.5]) g.caja(x, -2.5, 0, x + 0.2, -2.3, 2.6, '#2b2b2e')
  return g.fin(A)
}

/**
 * Tanque de aireación de la planta (mira a -y): una alberca de concreto con el agua un poco por debajo del borde, mamparas
 * en serpentín, pasarela con barandal amarillo y los difusores de aire en hileras.
 */
function modeloReactor(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_REACTOR
  const F = FONDO_DE_REACTOR
  const borde = { azotea: true, colorAzotea: '#b9b9b3' }
  g.caja(0, 0, 0, A, 0.5, 1.5, PLANTA_CONCRETO, borde)
  g.caja(0, F - 0.5, 0, A, F, 1.5, PLANTA_CONCRETO, borde)
  g.caja(0, 0.5, 0, 0.5, F - 0.5, 1.5, PLANTA_CONCRETO, borde)
  g.caja(A - 0.5, 0.5, 0, A, F - 0.5, 1.5, PLANTA_CONCRETO, borde)
  g.suelo(0.5, 0.5, A - 0.5, F - 0.5, 1.0, PLANTA_AGUA, Material.vidrio)
  for (const k of [1, 2, 3])
    g.caja(
      (A * k) / 4 - 0.15,
      k % 2 ? 0.5 : 6,
      0.9,
      (A * k) / 4 + 0.15,
      k % 2 ? F - 6 : F - 0.5,
      1.5,
      PLANTA_CONCRETO,
    )
  for (const k of [1, 3, 5, 7])
    for (let y = 5; y < F - 4; y += 6)
      g.caja((A * k) / 8 - 0.3, y - 0.3, 1.0, (A * k) / 8 + 0.3, y + 0.3, 1.12, '#d4dcde', {
        detalle: true,
      })
  g.caja(0, F / 2 - 0.6, 1.5, A, F / 2 + 0.6, 1.65, '#8d8d88')
  for (const y of [F / 2 - 0.6, F / 2 + 0.6]) {
    for (let x = 0.2; x < A; x += 3)
      g.caja(x, y - 0.03, 1.65, x + 0.06, y + 0.03, 2.6, PLANTA_AMARILLO, { detalle: true })
    g.caja(0, y - 0.02, 2.5, A, y + 0.02, 2.56, PLANTA_AMARILLO, { detalle: true })
  }
  return g.fin(A)
}

/**
 * Clarificador secundario (mira a -y): un tanque redondo de concreto con el agua a ras, el pilar central, la pasarela
 * con barandal amarillo y, en una esquina, una bomba azul con su tubo café. Sale de la foto del propietario.
 */
function modeloClarificador(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CLARIFICADOR
  const c = A / 2
  g.sector(c, c, 4.95, c, 0, 4.4, 0, Math.PI * 2, '#bdbdb7', 28)
  g.sector(c, c, 0, 4.95, 3.55, 3.57, 0, Math.PI * 2, PLANTA_AGUA, 28)
  g.caja(c - 0.5, c - 0.5, 0, c + 0.5, c + 0.5, 4.2, PLANTA_CONCRETO)
  g.caja(0.4, c - 0.45, 4.4, A - 0.4, c + 0.45, 4.55, '#8d8d88')
  for (const y of [c - 0.45, c + 0.45]) {
    for (const x of [0.4, c - 0.03, A - 0.46])
      g.caja(x, y - 0.03, 4.55, x + 0.06, y + 0.03, 5.5, PLANTA_AMARILLO, { detalle: true })
    g.caja(0.4, y - 0.02, 5.4, A - 0.4, y + 0.02, 5.46, PLANTA_AMARILLO, { detalle: true })
  }
  g.caja(0.2, 0.2, 0, 1.4, 1.1, 0.9, '#2b6fb5')
  g.caja(1.4, 0.5, 0.45, 3.2, 0.8, 0.75, '#8a5a35', { detalle: true })
  return g.fin(A)
}

/** Caseta de control de la planta (mira a -y): paredes blancas, azotea gris con borde, puerta, ventana y un equipo de aire. */
function modeloCasetaPlanta(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CASETA_PLANTA
  const F = FONDO_DE_CASETA_PLANTA
  g.caja(0, 0, 0, A, F, 3.4, '#e7e5df', {
    azotea: true,
    colorAzotea: '#8d9195',
    borde: true,
    colorBorde: '#d8d5cc',
  })
  g.frente(0.8, 2.0, 0, 2.2, -0.02, '#5d6770', Material.persiana)
  g.frente(3.0, 5.6, 1.0, 2.3, -0.02, VIDRIO, Material.vidrio)
  g.frente(6.2, 7.6, 1.0, 2.3, -0.02, VIDRIO, Material.vidrio)
  g.caja(A - 2.2, F - 2.4, 3.4, A - 0.6, F - 0.8, 4.3, '#c4c5c2', { detalle: true })
  return g.fin(A)
}

/** Medidas de la bahía de Plaza Luna, en metros: trece forman el edificio. */
export const ANCHO_DE_LUNA = 5.03
export const FONDO_DE_LUNA = 14

/** Medidas de Carvani, en metros (el marco de scripts/map/lib/carvani.ts). */
export const ANCHO_DE_CARVANI_TORRE_1 = 32.5
export const FONDO_DE_CARVANI_TORRE_1 = 27.5
export const ANCHO_DE_CARVANI_CENTRAL = 26
export const FONDO_DE_CARVANI_CENTRAL = 33.5
export const ANCHO_DE_CARVANI_TORRE_2 = 43.5
export const FONDO_DE_CARVANI_TORRE_2 = 27
export const ANCHO_DE_CARVANI_HOTEL = 27
export const FONDO_DE_CARVANI_HOTEL = 44
export const ANCHO_DE_CARVANI_EMERGENCIAS = 27.2
export const FONDO_DE_CARVANI_EMERGENCIAS = 60.5
export const ANCHO_DE_CONTENEDOR_DE_OBRA = 6.1
export const FONDO_DE_CONTENEDOR_DE_OBRA = 2.44
export const ANCHO_DE_GRUA_TORRE = 50
export const FONDO_DE_GRUA_TORRE = 3
export const ANCHO_DE_XENICA = 6
export const FONDO_DE_XENICA = 20
export const ANCHO_DE_GOLF_SALON = 26
export const FONDO_DE_GOLF_SALON = 12
export const ANCHO_DE_GOLF_CLUB = 18
export const FONDO_DE_GOLF_CLUB = 10.5
export const ANCHO_DE_GOLF_ALMACEN = 20
export const FONDO_DE_GOLF_ALMACEN = 11
/** Vigas de obra de Xënica: rojo vino. */
const XENICA_VIGA = '#6e1f2e'

const CARVANI_MURO = '#eeede8'
/** La lámina azul con que se impermeabiliza el muro antes del acabado: sin letras ni marca. */
const CARVANI_LAMINA = '#1ea4cc'
const CARVANI_ACERO = '#d6d8d5'
const CARVANI_ACERO_ROJO = '#a8442f'

/**
 * Torre revestida de Carvani (mira a -y): muro blanco con ventanas oscuras, vitrina corrida en planta baja, una franja
 * vertical de lámina azul sobre el núcleo y, en la azotea, los equipos. Sale de las fotos de obra del propietario.
 */
function modeloTorreCarvani(
  A: number,
  F: number,
  pisos: number,
  cuarto = false,
  techo = '#8d9195',
): ModeloCasa {
  const g = new Malla()
  const H = pisos * PISO
  g.caja(0, 0, 0, A, F, H, CARVANI_MURO, {
    azotea: true,
    colorAzotea: techo,
    borde: true,
    colorBorde: '#dcdad3',
  })
  g.frente(1, A - 1, 0.2, PISO - 0.5, 0, VIDRIO, Material.vidrio)
  g.frente(0.2, A - 0.2, PISO - 0.5, PISO, 0, CARVANI_LAMINA)
  const n0 = A * 0.62
  g.frente(n0, n0 + 3, PISO, H, 0, CARVANI_LAMINA)
  for (let k = 1; k < pisos; k++) {
    const [z0, z1] = [k * PISO + 0.8, k * PISO + 2.4]
    for (let x = 2.2; x < A - 3; x += 3.6) {
      if (x + 1.5 > n0 && x < n0 + 3) continue
      g.frente(x, x + 1.5, z0, z1, 0, '#3a4048', Material.vidrio)
      g.atras(x, x + 1.5, z0, z1, F, '#3a4048', Material.vidrio)
    }
    for (let y = 3; y < F - 4; y += 4)
      for (const [x, lado] of [
        [0, -1],
        [A, 1],
      ] as const)
        g.costado(y, y + 1.5, z0, z1, x, lado, '#3a4048', Material.vidrio)
  }
  g.caja(A * 0.2, F * 0.5, H, A * 0.2 + 4, F * 0.5 + 3, H + 1.8, '#9a9da0', { detalle: true })
  if (cuarto) g.caja(A * 0.5, F * 0.3, H, A * 0.5 + 8, F * 0.3 + 8, H + PISO, CARVANI_MURO)
  return g.fin(A)
}

/**
 * Entrada de emergencias de Carvani (mira a -y): un piso de concreto con dos puertas de ambulancia oscuras y un volado
 * sobre columnas delante. Es una estimación: el propietario cree que el acceso es subterráneo.
 */
function modeloEmergenciasCarvani(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_CARVANI_EMERGENCIAS, FONDO_DE_CARVANI_EMERGENCIAS]
  g.caja(0, 0, 0, A, F, PISO, '#cfcdc6', {
    azotea: true,
    colorAzotea: '#8d9195',
    borde: true,
    colorBorde: '#dcdad3',
  })
  for (const x of [4, A - 10]) g.frente(x, x + 6, 0, 2.6, 0, '#2f3338')
  g.caja(1.5, -5, PISO - 0.3, A - 1.5, 0, PISO, '#9a9da0', { azotea: true, colorAzotea: '#9a9da0' })
  for (const x of [2, A - 2.4])
    g.caja(x, -4.8, 0, x + 0.4, -4.4, PISO - 0.3, '#b9bab6', { detalle: true })
  return g.fin(A)
}

/** Contenedor de obra (oficina o bodega): una caja de lámina con puerta y dos ventanas, de color liso. */
function modeloContenedorDeObra(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_CONTENEDOR_DE_OBRA, FONDO_DE_CONTENEDOR_DE_OBRA]
  g.caja(0, 0, 0.2, A, F, 2.6, '#b4663f', { azotea: true, colorAzotea: '#9c5634' })
  g.frente(0.4, 1.3, 0.2, 2.1, 0, '#3a3d40')
  for (const x of [2.4, 4.2]) g.frente(x, x + 1, 1.1, 1.9, 0, '#7f9aa8')
  g.caja(0.3, 0.2, 0, 0.7, F - 0.2, 0.2, '#6b6d70', { detalle: true })
  g.caja(A - 0.7, 0.2, 0, A - 0.3, F - 0.2, 0.2, '#6b6d70', { detalle: true })
  return g.fin(A)
}

/**
 * Grúa torre de obra: mástil de 42 m, pluma de 46 m a un lado y contrapluma con lastre al otro. Va de este a oeste en su
 * pieza, de 50 x 3 m. Solo forma y color: sin letras ni marcas.
 */
function modeloGruaTorre(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_GRUA_TORRE, FONDO_DE_GRUA_TORRE]
  const amarillo = '#e0b21f'
  const x0 = 33
  g.caja(x0 - 1.6, 0, 0, x0 + 1.6, F, 0.8, '#8d9195')
  g.caja(x0 - 0.8, 0.7, 0.8, x0 + 0.8, F - 0.7, 42, amarillo)
  g.caja(x0 - 1.4, 0.4, 42, x0 + 1.4, F - 0.4, 44.4, amarillo)
  g.caja(0.5, 1.15, 42.2, x0 - 1.4, F - 1.15, 43.4, amarillo)
  g.caja(x0 + 1.4, 1.15, 42.2, A - 0.5, F - 1.15, 43.2, amarillo)
  g.caja(A - 5, 0.5, 40.6, A - 0.5, F - 0.5, 42.2, '#7a7d80')
  g.caja(x0 - 4.2, 0.5, 40.4, x0 - 1.4, F - 0.5, 42.4, '#5f6468')
  g.caja(6, 1.35, 38, 6.6, F - 1.35, 42.2, '#3a3d40', { detalle: true })
  return g.fin(A)
}

const CONCRETO_EN_OBRA = '#bcb6a8'

/**
 * Estructura de acero de Carvani (mira a -y): columnas, vigas de borde en cada nivel, las losas de los primeros niveles y,
 * como detalle, las vigas secundarias. Las columnas de planta baja van pintadas de rojo, como en las fotos.
 */
function modeloEsqueletoCarvani(
  A: number,
  F: number,
  pisos: number,
  losas: number,
  viga = CARVANI_ACERO,
  concreto?: string,
): ModeloCasa {
  const g = new Malla()
  const H = pisos * PISO
  const lineas = (L: number, paso: number): number[] => {
    const n = Math.max(1, Math.round(L / paso))
    return Array.from({ length: n + 1 }, (_, k) => 0.2 + ((L - 0.4) * k) / n)
  }
  for (const x of lineas(A, 7.2))
    for (const y of lineas(F, 6.7)) {
      g.caja(x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, PISO, concreto ?? CARVANI_ACERO_ROJO)
      // En concreto las columnas asoman sobre la última losa, con el armado a la espera del siguiente nivel.
      const tope = concreto ? H + 0.8 : H
      g.caja(x - 0.2, y - 0.2, PISO, x + 0.2, y + 0.2, tope, concreto ?? CARVANI_ACERO)
    }
  for (let k = 1; k <= pisos; k++) {
    const z = k * PISO - 0.5
    g.caja(0, 0, z, A, 0.3, z + 0.5, viga)
    g.caja(0, F - 0.3, z, A, F, z + 0.5, viga)
    g.caja(0, 0.3, z, 0.3, F - 0.3, z + 0.5, viga)
    g.caja(A - 0.3, 0.3, z, A, F - 0.3, z + 0.5, viga)
    for (const y of lineas(F, 6.7).slice(1, -1))
      g.caja(0.3, y - 0.15, z, A - 0.3, y + 0.15, z + 0.5, viga, { detalle: true })
    for (let x = 3.6; x < A - 1; x += 3.6)
      g.caja(x - 0.06, 0.3, z + 0.1, x + 0.06, F - 0.3, z + 0.4, viga, { detalle: true })
  }
  for (let k = 1; k <= losas; k++)
    g.caja(0.3, 0.3, k * PISO - 0.15, A - 0.3, F - 0.3, k * PISO, '#8f9296', {
      azotea: true,
      colorAzotea: '#9a9da0',
    })
  return g.fin(A)
}

/** Módulo de las torres de Condesa II y su fondo, en metros. */
export const ANCHO_DE_CONDESA2 = 13.4
export const FONDO_DE_CONDESA2 = 11
const ANCHO_DE_CASETA_CONDESA2 = 14
const FONDO_DE_CASETA_CONDESA2 = 6.5

/** Bahía de Distrito Nandú, su portal de entrada y su muro de remate, en metros. */
export const ANCHO_DE_NANDU = 8.2
export const ANCHO_DE_PORTAL_NANDU = 12
export const ANCHO_DE_MURO_NANDU = 0.6
export const FONDO_DE_NANDU = 14
/** Capilla de la Anáhuac: el rectángulo que encierra su planta de ocho lados, en metros. */
export const ANCHO_DE_CAPILLA = 34
export const FONDO_DE_CAPILLA = 31
export const ANCHO_DE_ANAHUAC_A = 52
export const FONDO_DE_ANAHUAC_A = 85
export const ANCHO_DE_ANAHUAC_B = 53
export const FONDO_DE_ANAHUAC_B = 37
export const ANCHO_DE_ANAHUAC_C = 84
export const ANCHO_DE_ANAHUAC_IDEA = 52
export const ANCHO_DE_LIDERAZGO = 59
export const ANCHO_DE_ANAHUAC_ABI = 132
export const ANCHO_DE_ANAHUAC_ESTACIONAMIENTO = 88
export const ANCHO_DE_ANAHUAC_POLIDEPORTIVO = 102
export const ANCHO_DE_ANAHUAC_BANOS = 16.7
export const FONDO_DE_ANAHUAC_C = 41
export const FONDO_DE_ANAHUAC_IDEA = 52
export const FONDO_DE_LIDERAZGO = 45
export const FONDO_DE_ANAHUAC_ABI = 33
export const FONDO_DE_ANAHUAC_ESTACIONAMIENTO = 34
export const FONDO_DE_ANAHUAC_POLIDEPORTIVO = 62.5
export const FONDO_DE_ANAHUAC_BANOS = 11.3
export const ANCHO_DE_SANITARIOS_JAMADI = 15
export const FONDO_DE_SANITARIOS_JAMADI = 9.2
export const ANCHO_DE_ESCALADA_JAMADI = 14
export const FONDO_DE_ESCALADA_JAMADI = 8
export const ANCHO_DE_TORRE_JAMADI = 1.7
export const FONDO_DE_TORRE_JAMADI = 1.1
/** Discovery Center (el rectángulo de su huella) y el pabellón de oficinas con el que se dibujan las demás huellas de su zona, en metros. */
export const ANCHO_DE_DISCOVERY = 41.7
export const FONDO_DE_DISCOVERY = 25.6
export const ANCHO_DE_OFICINA = 12
export const FONDO_DE_OFICINA = 10
/** La oficina de Querétaro Moderno (su huella de Overture, 12,6 por 10,8 m). */
export const ANCHO_DE_QM = 12.6
export const FONDO_DE_QM = 10.8
/** El cobertizo del vivero de Cactario (la huella de Overture, 25,96 por 12,87 m). */
export const ANCHO_DE_VIVERO = 26
export const FONDO_DE_VIVERO = 12.9
/** Fondo base de cada modelo, en metros, en el mismo orden que `crearModelos` (lo usa la disposición para escalar a lo hondo). */
export const FONDO_DE_MODELO: readonly number[] = [
  10,
  10,
  10,
  FONDO,
  FONDO,
  FONDO_DE_AMENIDADES,
  FONDO_DE_ROBLES,
  FONDO_DE_ROBLES,
  FONDO_DE_ROBLES,
  FONDO_DE_ROBLES,
  FONDO_DE_CLUB,
  FONDO_DE_SABBIA,
  FONDO_DE_FOGATERO,
  FONDO_DE_ZURI,
  FONDO_DE_ZURI,
  FONDO_DE_AMENIDADES_ZURI,
  FONDO_DE_XENTRIC,
  FONDO_DE_PABELLON,
  FONDO_DE_CASETA,
  FONDO_DE_PORTAL_ROBLES,
  FONDO_DE_PORTAL_ALTANA,
  FONDO_DE_PORTAL_SABBIA,
  FONDO_DE_PORTAL_DOSAGUAS,
  FONDO_DE_PORTAL_ZURI,
  FONDO_DE_PASEO_PABELLON,
  FONDO_DE_PASEO_BAHIA,
  FONDO_DE_PASEO_OXXO,
  FONDO_DE_ANYTIME,
  FONDO_DE_SUITES,
  FONDO_DE_TORRE,
  FONDO_DE_PASEO_BAHIA,
  FONDO_DE_HEB,
  FONDO_DE_ZIELO,
  FONDO_DE_ZIELO,
  FONDO_DE_ZIELO,
  FONDO_DE_ZIELO,
  FONDO_DE_TOTEM,
  FONDO_DE_ALMACEN,
  FONDO_DE_BANCO,
  FONDO_DE_PASEO_BAHIA,
  FONDO_DE_ESQUINA,
  FONDO_DE_NWL,
  FONDO_DE_PASEO_BAHIA,
  FONDO_DE_CONDESA,
  FONDO_DE_CONDESA,
  FONDO_DE_FOODTRUCK,
  FONDO_DE_FOODTRUCK,
  FONDO_DE_FOODTRUCK,
  FONDO_DE_WALMART,
  FONDO_DE_LOOP,
  FONDO_DE_LOOP,
  FONDO_DE_OXXO_BIZNAGA,
  FONDO_DE_ASTURIANO_CEIBA,
  FONDO_DE_ALTUS_BLOQUE,
  FONDO_DE_ALTUS_ALA,
  FONDO_DE_ALTUS_CUERPO,
  FONDO_DE_MOL_TORRE,
  FONDO_DE_MOL_ALA,
  FONDO_DE_MOL_CUNA,
  FONDO_DE_MOL_EXTREMO,
  FONDO_DE_MOL_DIAGONAL,
  FONDO_DE_ENTRADA_INTERCEPTA,
  FONDO_DE_POSTE_INTERCEPTA,
  FONDO_DE_CLUB_INTERCEPTA,
  FONDO_DE_REACTOR,
  FONDO_DE_CLARIFICADOR,
  FONDO_DE_CASETA_PLANTA,
  FONDO_DE_ENTRADA_INTERCEPTA,
  FONDO_DE_CARVANI_TORRE_1,
  FONDO_DE_CARVANI_CENTRAL,
  FONDO_DE_CARVANI_TORRE_2,
  FONDO_DE_CARVANI_HOTEL,
  FONDO_DE_CARVANI_EMERGENCIAS,
  FONDO_DE_CONTENEDOR_DE_OBRA,
  FONDO_DE_GRUA_TORRE,
  FONDO_DE_XENICA,
  FONDO_DE_GOLF_SALON,
  FONDO_DE_GOLF_CLUB,
  FONDO_DE_GOLF_ALMACEN,
  FONDO_DE_LUNA,
  FONDO_DE_LUNA,
  FONDO_DE_LUNA,
  FONDO_DE_XENICA,
  FONDO_DE_CONDESA2,
  FONDO_DE_CASETA_CONDESA2,
  FONDO_DE_NANDU,
  FONDO_DE_NANDU,
  FONDO_DE_NANDU,
  FONDO_DE_NANDU,
  FONDO_DE_CAPILLA,
  FONDO_DE_ANAHUAC_A,
  FONDO_DE_ANAHUAC_B,
  FONDO_DE_ANAHUAC_C,
  FONDO_DE_ANAHUAC_IDEA,
  FONDO_DE_LIDERAZGO,
  FONDO_DE_ANAHUAC_ABI,
  FONDO_DE_ANAHUAC_ESTACIONAMIENTO,
  FONDO_DE_ANAHUAC_POLIDEPORTIVO,
  FONDO_DE_ANAHUAC_BANOS,
  FONDO_DE_SANITARIOS_JAMADI,
  FONDO_DE_ESCALADA_JAMADI,
  FONDO_DE_TORRE_JAMADI,
  FONDO_DE_DISCOVERY,
  FONDO_DE_OFICINA,
  FONDO_DE_VIVERO,
  FONDO_DE_OFICINA,
  FONDO_DE_QM,
]

/**
 * Un módulo de cuatro pisos de Condesa II (mira a -y): bandas claras que marcan cada piso, dos ventanales oscuros por
 * nivel, el hueco de la escalera al centro con sus jardineras y la planta baja de piedra clara.
 */
function modeloCondesa2(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CONDESA2
  const F = FONDO_DE_CONDESA2
  const H = 4 * PISO
  const BANDA = '#e2e4dc'
  const PANEL = '#8d9084'
  const CRISTAL = '#33404c'
  g.caja(0, 0, 0, A, F, H, '#c9ccc2', { azotea: true, borde: true, colorBorde: BANDA })
  g.frente(0, A, 0.05, PISO - 0.2, -0.01, '#d6d6cf', Material.piedra)
  for (let n = 0; n < 4; n++) {
    const z = n * PISO
    if (n) g.caja(0, -0.3, z - 0.2, A, 0, z + 0.9, BANDA)
    for (const x of [0.07, 0.69]) {
      g.frente(A * x, A * (x + 0.24), z + 1, z + 2.7, -0.03, CRISTAL, Material.vidrio)
      g.atras(A * x, A * (x + 0.24), z + 1, z + 2.5, F, CRISTAL, Material.vidrio)
    }
    g.frente(A * 0.38, A * 0.62, z + 0.05, z + PISO - 0.25, -0.02, '#565a52')
    if (n)
      for (const x of [0.29, 0.63])
        g.frente(A * x, A * (x + 0.08), z + 0.95, z + 2.75, -0.02, PANEL)
    if (n) {
      g.caja(A * 0.37, -0.55, z + 0.9, A * 0.63, -0.3, z + 1.2, '#8a5a48', { detalle: true })
      for (const x of [0.43, 0.57]) g.planta(A * x, -0.42, 'dalea', 0.22, z + 1.2)
    }
  }
  g.caja(A * 0.4, F * 0.3, H, A * 0.6, F * 0.7, H + 0.5, '#b9bab4', { detalle: true })
  return g.fin(A)
}

/**
 * La caseta de Condesa II (mira a -y, hacia quien llega): losa oscura en voladizo sobre los dos carriles, pilar de
 * piedra al centro, muro alto de laja a un lado, apoyo en V al otro y rejas negras. Sin letras.
 */
function modeloCasetaCondesa2(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_CASETA_CONDESA2
  const F = FONDO_DE_CASETA_CONDESA2
  const NEGRO = '#222326'
  g.caja(0, 1, 0, 0.9, F - 1, 8, '#4a4845', { material: Material.piedra })
  g.caja(0.9, 0.4, 4.9, A, F - 0.4, 5.8, NEGRO)
  g.caja(5.8, 1.2, 0, 8.4, F - 1.2, 4.9, '#c9bfa8', { material: Material.piedra })
  g.frente(7, 8, 1.1, 2.6, 1.2, '#e8dcae', Material.vidrio)
  // El apoyo en V: dos tornapuntas que salen del mismo pie.
  for (const x of [A - 2, A - 0.4])
    g.plano(
      [
        [A - 1.3, 1, 0],
        [A - 1, 1, 0],
        [x + 0.3, 1, 4.9],
        [x, 1, 4.9],
      ],
      [0, -1, 0],
      NEGRO,
      0,
      [0.3, 4.9],
    )
  for (const [x0, x1] of [
    [0.9, 5.8],
    [8.4, A - 2.1],
  ] as const) {
    for (const [a, b] of tramos(x0, x1, 0.5))
      g.frente(a, a + Math.min(0.1, b - a), 0.1, 2.3, 2, NEGRO)
    g.frente(x0, x1, 2.1, 2.2, 1.99, NEGRO)
  }
  return g.fin(A)
}

/**
 * Planta de ocho lados en sentido antihorario; el frente (y = 0) es la fachada corta del mosaico. No es simétrica de
 * lado a lado: así la trazó el propietario, con las diagonales más anchas hacia un costado.
 */
export const PLANTA_CAPILLA = [
  [8, 0],
  [19, 0],
  [34, 12],
  [34, 19],
  [19, 31],
  [8, 31],
  [0, 19],
  [0, 12],
] as const

/**
 * La Capilla Universitaria de la Anáhuac: prisma blanco de ocho lados con cornisa volada, celosías terracota, aletas
 * blancas entre franjas doradas y, al frente, el marco alto del mosaico. Del mosaico solo la forma y el color. En los
 * muros de atrás asoma la planta baja de cristal.
 */
function modeloCapillaAnahuac(): ModeloCasa {
  const g = new Malla()
  const MURO = '#efece5'
  const ORO = '#b3915a'
  const CRISTAL = '#ccdadb'
  type P2 = readonly [number, number]
  const largo = (p: P2, q: P2): number => Math.hypot(q[0] - p[0], q[1] - p[1])
  const lados = PLANTA_CAPILLA.length
  const esquina = (i: number): P2 => PLANTA_CAPILLA[(i + lados) % lados] as P2
  const afuera = (p: P2, q: P2): P2 => [(q[1] - p[1]) / largo(p, q), (p[0] - q[0]) / largo(p, q)]
  // La cornisa es la misma planta corrida 0.7 m hacia fuera.
  const cornisa = PLANTA_CAPILLA.map((p, i): P2 => {
    const a = afuera(esquina(i - 1), p)
    const b = afuera(p, esquina(i + 1))
    const k = 0.7 / (1 + a[0] * b[0] + a[1] * b[1])
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]
  })
  g.prisma(PLANTA_CAPILLA, 0, 13, MURO)
  g.prisma(cornisa, 13, 13.6, MURO, '#dcd9d2')
  /** Bahías de celosía y aletas en el muro `i`, con `margen` liso en las orillas; con `bajo`, sobre el cristal. */
  const fachada = (i: number, margen: number, bajo: boolean): void => {
    const p = esquina(i)
    const q = esquina(i + 1)
    const t1 = largo(p, q) - margen
    const n = Math.max(1, Math.round((t1 - margen) / 3.8))
    const w = (t1 - margen) / n
    const z = bajo ? 4.2 : 0.3
    for (let k = 0; k < n; k++) {
      const a = margen + k * w
      if (bajo) {
        g.pano(p, q, [a + 0.3, a + w - 0.3], [0.2, 3.5], '#26292e', 0.04)
        g.pano(p, q, [a + 0.5, a + w - 0.5], [0.4, 3.3], CRISTAL, 0.07)
      }
      g.pano(p, q, [a + 0.45, a + w - 0.45], [z, z + 3.8], '#a87068', 0.04)
      g.pano(p, q, [a + 0.9, a + w - 0.9], [z + 1, z + 2.9], CRISTAL, 0.07)
      g.pano(p, q, [a + 0.45, a + w - 0.45], [z + 4.2, 12.4], '#cfc8ba', 0.04)
      for (const f of [0.3, 0.5, 0.7])
        g.pano(p, q, [a + w * f - 0.12, a + w * f + 0.12], [z + 4.2, 12.4], '#fbfaf6', 0.2)
      if (k > 0) g.pano(p, q, [a - 0.25, a + 0.25], [z, 12.4], ORO, 0.1)
    }
  }
  // El muro 0 es el frente; 1 y 7, las diagonales de delante; 2 y 6, los costados; 3, 4 y 5, la parte de atrás.
  for (const i of [1, 7]) fachada(i, 1.2, false)
  for (const i of [2, 6]) fachada(i, 0.8, false)
  for (const i of [3, 4, 5]) fachada(i, 1.2, true)
  // El marco del frente: dos jambas y el dintel salen del muro y dejan el mosaico remetido.
  g.caja(8, -1.6, 0, 9.2, 0, 14, MURO)
  g.caja(17.8, -1.6, 0, 19, 0, 14, MURO)
  g.caja(9.2, -1.6, 13, 17.8, 0, 14, MURO)
  g.frente(9.2, 17.8, 3.4, 13, -0.03, '#cdbfa0')
  g.frente(12.4, 14.6, 4.6, 11.8, -0.06, ORO)
  g.frente(11.8, 15.2, 5.6, 10.8, -0.07, ORO)
  g.frente(12.8, 14.2, 5.4, 11, -0.1, '#3f7f78')
  g.frente(11.5, 15.5, 0, 3, -0.03, '#3a3f45', Material.vidrio)
  return g.fin(ANCHO_DE_CAPILLA)
}

/**
 * Planta del Edificio A de la Anáhuac, en sentido antihorario. El frente (y = 0) es la entrada, entre dos volúmenes;
 * x crece hacia el sur del campus y y hacia el fondo del edificio.
 */
export const PLANTA_ANAHUAC_A = [
  [0, 0],
  [14, 0],
  [14, 11],
  [30, 11],
  [30, 0],
  [44, 0],
  [44, 61],
  [52, 61],
  [52, 84],
  [30, 84],
  [30, 68],
  [14, 68],
  [14, 85],
  [0, 85],
] as const
/** El patio central, sin techo. */
export const PATIO_ANAHUAC_A = [
  [12, 27],
  [28, 27],
  [28, 49],
  [12, 49],
] as const

/**
 * El Edificio IDEA, medido sobre la aérea del campus que dio el propietario: su frente (el mural) es y = 0, el norte, y x
 * corre al poniente. Las dos alas y la barra norte en U, de cuatro niveles; bajo el patio queda el primer nivel, así que la
 * losa del patio va un piso arriba; y dos cubos de dos niveles en la punta sur.
 */
export const PLANTA_ANAHUAC_IDEA = [
  [0, 0],
  [52, 0],
  [52, 43],
  [38.5, 43],
  [38.5, 14],
  [13.5, 14],
  [13.5, 43],
  [0, 43],
] as const
export const LOSA_ANAHUAC_IDEA = [
  [13.5, 14],
  [38.5, 14],
  [38.5, 43],
  [33, 43],
  [33, 46],
  [13.5, 46],
] as const
export const CUBOS_ANAHUAC_IDEA = [
  [
    [0, 43],
    [13.5, 43],
    [13.5, 52],
    [0, 52],
  ],
  [
    [33, 43],
    [52, 43],
    [52, 52],
    [33, 52],
  ],
] as const

/**
 * El Centro de Liderazgo, un octágono medido sobre la aérea del campus: y = 0 es su cara norte y x corre al poniente. Los
 * primeros 9 m de x quedan para la escalinata, que sale en diagonal de la esquina nororiente.
 */
export const PLANTA_LIDERAZGO = [
  [24, 0],
  [44, 0],
  [59, 14],
  [59, 31],
  [44, 45],
  [24, 45],
  [9, 31],
  [9, 14],
] as const

/**
 * El Edificio ABI: y = 0 es su fachada sur, la del campus, y x corre al oriente. La silueta junta el piso volado de
 * arriba (33 m de fondo), la nave baja con su explanada y la escalinata de la punta oriente.
 */
export const PLANTA_ANAHUAC_ABI = [
  [0, 0],
  [66, 0],
  [66, 3],
  [109.5, 3],
  [108, -3],
  [119.5, -3],
  [131.5, 26],
  [66, 26],
  [66, 33],
  [0, 33],
] as const

/** El estacionamiento techado del campus: y = 0 es su cara norte y x corre al poniente. */
export const PLANTA_ANAHUAC_ESTACIONAMIENTO = [
  [0, 0],
  [88, 0],
  [88, 34],
  [0, 34],
] as const

/** El polideportivo: y = 0 es el borde de la pista (mira al norte) y x corre al poniente. */
export const PLANTA_ANAHUAC_POLIDEPORTIVO = [
  [0, 0],
  [39.3, 0],
  [39.3, 3.9],
  [102, 3.9],
  [102, 34.1],
  [48.5, 34.1],
  [48.5, 62.5],
  [0, 62.5],
] as const

/** Los baños de las canchas: y = 0 mira a las canchas, al sur. */
export const PLANTA_ANAHUAC_BANOS = [
  [0, 0],
  [16.7, 0],
  [16.7, 11.3],
  [0, 11.3],
] as const

const CAMPUS_MURO = '#eeebe4'
const CAMPUS_AZOTEA = '#dddad3'
const CAMPUS_REMATE = '#8a8170'
const CAMPUS_CANTERA = '#c3bdb1'
const CAMPUS_VIDRIO = '#343b43'

/** Lo que comparten los edificios de la Anáhuac: ventanas con marco de cantera, franjas y paneles solares. */
function piezasDeCampus(g: Malla) {
  type P2 = readonly [number, number]
  const largo = (p: P2, q: P2): number => Math.hypot(q[0] - p[0], q[1] - p[1])
  /** Una ventana con su marco, centrada en `c` metros del muro, de ancho `w`. */
  const ventana = (p: P2, q: P2, c: number, w: number, z: P2, marco = CAMPUS_CANTERA): void => {
    g.pano(p, q, [c - w / 2 - 0.18, c + w / 2 + 0.18], [z[0] - 0.18, z[1] + 0.18], marco, 0.04)
    g.pano(p, q, [c - w / 2, c + w / 2], z, CAMPUS_VIDRIO, 0.07, Material.vidrio)
  }
  /** Ventanas en dos plantas a lo largo de un muro, cada `paso` metros. */
  const dosPlantas = (p: P2, q: P2, w: number, paso: number): void => {
    const n = Math.max(1, Math.floor(largo(p, q) / paso))
    for (let k = 0; k < n; k++) {
      const c = ((k + 0.5) * largo(p, q)) / n
      for (const z of [0.6, 3.5]) ventana(p, q, c, w, [z, z + 1.8])
    }
  }
  /** Franja de lado a lado de un muro (el remate y las entrecalles). */
  const franja = (p: P2, q: P2, z: P2, color: string): void =>
    g.pano(p, q, [0, largo(p, q)], z, color, 0.03)
  /**
   * Paneles solares: módulos en una retícula de oriente a poniente, inclinados hacia el sur, dentro de los rectángulos
   * `techos`. `E` y `S` son el oriente y el sur vistos desde el modelo.
   */
  const paneles = (
    E: P2,
    S: P2,
    techos: readonly (readonly [number, number, number, number])[],
    alto: number,
  ): void => {
    for (let i = -30; i <= 30; i++)
      for (let j = -30; j <= 30; j++) {
        const cx = E[0] * i * 4.1 + S[0] * j * 3
        const cy = E[1] * i * 4.1 + S[1] * j * 3
        const en = (a: number, b: number): V3 => [
          cx + E[0] * a + S[0] * b,
          cy + E[1] * a + S[1] * b,
          alto + 0.5 - b * 0.35,
        ]
        const P = [en(-1.9, 0.85), en(1.9, 0.85), en(1.9, -0.85), en(-1.9, -0.85)]
        if (
          techos.some(([x0, y0, x1, y1]) =>
            P.every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1),
          )
        )
          g.plano(P, [S[0] * 0.330353, S[1] * 0.330353, 0.943858], '#3d5a86', 0, [3.8, 1.7])
      }
  }
  return { largo, ventana, dosPlantas, franja, paneles }
}

/**
 * El Edificio A: cuerpo blanco de dos plantas alrededor de un patio con arcadas de cantera, la entrada entre dos
 * volúmenes más altos, la fachada sur con pilastras y marquesina naranja, y paneles solares en la azotea, en filas de
 * oriente a poniente (giradas respecto del edificio). Sin letras ni escudos. Las alturas son estimadas de sus fotos.
 */
function modeloAnahuacA(): ModeloCasa {
  const g = new Malla()
  const [MURO, AZOTEA, REMATE] = [CAMPUS_MURO, CAMPUS_AZOTEA, CAMPUS_REMATE]
  const [CANTERA, VIDRIO] = [CAMPUS_CANTERA, CAMPUS_VIDRIO]
  const PILASTRA = '#f8f6f1'
  const CREMA = '#efe3c6'
  const HIERRO = '#2f2b29'
  const { largo, ventana, dosPlantas, franja, paneles } = piezasDeCampus(g)
  const H = 2 * PISO
  type P2 = readonly [number, number]
  const muro = (i: number): readonly [P2, P2] => [
    PLANTA_ANAHUAC_A[i] as P2,
    PLANTA_ANAHUAC_A[(i + 1) % PLANTA_ANAHUAC_A.length] as P2,
  ]
  g.muros(PLANTA_ANAHUAC_A, 0, H, MURO)
  for (let i = 0; i < PLANTA_ANAHUAC_A.length; i++) franja(...muro(i), [H - 0.25, H], REMATE)
  // La azotea, por tramos que rodean el patio (los volúmenes de la entrada ponen la suya).
  for (const [x0, y0, x1, y1] of [
    [0, 14, 14, 27],
    [14, 11, 30, 27],
    [30, 14, 44, 27],
    [0, 27, 12, 49],
    [28, 27, 44, 49],
    [0, 49, 44, 61],
    [0, 61, 52, 68],
    [0, 68, 14, 84],
    [30, 68, 52, 84],
    [0, 84, 14, 85],
  ] as const)
    g.caja(x0, y0, H - 0.05, x1, y1, H, AZOTEA)

  // Los dos volúmenes de la entrada, el sur más alto, con su entrecalle y su remate.
  for (const [x0, alto] of [
    [0, 7.5],
    [30, 9],
  ] as const) {
    const planta = [
      [x0, 0],
      [x0 + 14, 0],
      [x0 + 14, 14],
      [x0, 14],
    ] as const
    g.muros(planta, H, alto, MURO)
    g.caja(x0, 0, alto - 0.05, x0 + 14, 14, alto, AZOTEA)
    planta.forEach((p, i) => {
      franja(p, planta[(i + 1) % 4] as P2, [alto - 0.3, alto], REMATE)
    })
  }

  // La entrada: cuatro ventanas arriba, el vestíbulo de cristal y dos columnas, al final de un andador con gradas.
  const [ep, eq] = muro(2)
  for (const c of [2.4, 6.1, 9.9, 13.6]) ventana(ep, eq, c, 2.2, [3.4, 5.3])
  g.pano(ep, eq, [4, 12], [0, 2.6], '#2b3138', 0.05, Material.vidrio)
  for (const c of [1.8, 14.2]) ventana(ep, eq, c, 2, [0.5, 2.4])
  g.caja(19.8, 10.4, 0, 20.3, 11, 2.6, PILASTRA)
  g.caja(23.7, 10.4, 0, 24.2, 11, 2.6, PILASTRA)
  g.caja(19, 4, 0, 25, 5, 0.25, CANTERA)
  g.caja(19, 8, 0, 25, 11, 0.45, CANTERA)
  // Ventanas angostas en los costados del recibidor.
  for (const i of [1, 3]) {
    const [p, q] = muro(i)
    for (const c of [2, 5.5, 9]) ventana(p, q, c, 0.9, [0.4, 2.5])
  }
  // La cruz de cantera rosa junto al andador.
  g.caja(31.8, -2.7, 0, 32.3, -2.4, 2, '#b98678')
  g.caja(31.2, -2.7, 1.25, 32.9, -2.4, 1.65, '#b98678')

  // Fachada sur: dos ventanales al poniente, la columnata, el acceso con marquesina y más pilastras.
  const [sp, sq] = muro(5)
  for (const c of [4.5, 11]) for (const z of [0.5, 3.4]) ventana(sp, sq, c, 2.6, [z, z + 2.1])
  const bahias = (x: number, y0: number, y1: number, n: number, ancha = -1): void => {
    const w = (y1 - y0) / n
    for (let k = 0; k <= n; k++)
      g.caja(x, y0 + k * w - 0.22, 0, x + 0.4, y0 + k * w + 0.22, 5.6, PILASTRA)
    for (let k = 0; k < n; k++) {
      const p: P2 = [x, y0 + k * w]
      const q: P2 = [x, y0 + (k + 1) * w]
      g.pano(p, q, [0.3, w - 0.3], [2.3, 3.2], '#c4c2bc', 0.04)
      g.pano(p, q, [0.5, w - 0.5], [0.5, 2.3], VIDRIO, 0.07, Material.vidrio)
      if (k !== ancha) g.pano(p, q, [0.5, w - 0.5], [3.2, 5.3], VIDRIO, 0.07, Material.vidrio)
    }
    if (ancha >= 0)
      g.pano(
        [x, y0 + ancha * w],
        [x, y0 + (ancha + 1) * w],
        [0, w],
        [3.1, 5.2],
        VIDRIO,
        0.5,
        Material.vidrio,
      )
  }
  bahias(44, 16, 43, 9, 5)
  g.caja(42.4, 43, H, 44.3, 52, H + 0.6, MURO)
  for (const y of [45.4, 49.6]) ventana([44, y - 2], [44, y + 2], 2, 2.2, [3.3, 5.8])
  g.caja(44, 43.6, 2.6, 45.6, 51.4, 2.95, '#c8612f')
  g.pano([44, 44.5], [44, 50.5], [0, 6], [0, 2.5], '#2b3138', 0.05, Material.vidrio)
  bahias(44, 52, 61, 3)
  bahias(52, 61.4, 83.6, 7)

  // Los demás muros, con dos plantas de ventanas; el norte es el largo.
  dosPlantas(...muro(13), 2.2, 4.6)
  for (const i of [6, 8, 9, 10, 11, 12]) dosPlantas(...muro(i), 1.8, 4)

  // El patio: muros crema con arcada de columnas de cantera en dos plantas y barandal de hierro.
  const patio = [...PATIO_ANAHUAC_A].reverse()
  g.muros(patio, 0, H, CREMA)
  patio.forEach((p, i) => {
    const q = patio[(i + 1) % 4] as P2
    franja(p, q, [H - 0.25, H], REMATE)
    for (let c = 2.6; c < largo(p, q) - 2; c += 3.4)
      for (const z of [0, PISO]) ventana(p, q, c, 1.3, [z + 0.2, z + 2.2], '#d8ceb6')
  })
  for (const [z0, z1] of [
    [2.75, 3.25],
    [5.2, H],
  ] as const) {
    g.caja(12, 27, z0, 28, 28.8, z1, MURO)
    g.caja(12, 47.2, z0, 28, 49, z1, MURO)
    g.caja(12, 28.8, z0, 13.8, 47.2, z1, MURO)
    g.caja(26.2, 28.8, z0, 28, 47.2, z1, MURO)
  }
  const borde = [
    [13.8, 28.8],
    [26.2, 28.8],
    [26.2, 47.2],
    [13.8, 47.2],
  ] as const
  borde.forEach((p, i) => {
    const q = borde[(i + 1) % 4] as P2
    const n = i % 2 ? 4 : 3
    for (let k = 0; k < n; k++) {
      const x = p[0] + ((q[0] - p[0]) * k) / n
      const y = p[1] + ((q[1] - p[1]) * k) / n
      g.caja(x - 0.3, y - 0.3, 0, x + 0.3, y + 0.3, 5.2, CANTERA)
    }
    // El barandal se ve desde dentro del patio: el paño va del segundo punto al primero.
    g.pano(q, p, [0, largo(p, q)], [4.1, 4.2], HIERRO, 0)
    for (let c = 0.6; c < largo(p, q); c += 0.9) g.pano(q, p, [c, c + 0.08], [3.25, 4.1], HIERRO, 0)
  })
  // Las jardineras del patio, cada una con su árbol.
  for (const [x, y] of [
    [16.5, 32],
    [23.5, 32],
    [16.5, 44],
    [23.5, 44],
  ] as const) {
    g.caja(x - 0.6, y - 0.6, 0, x + 0.6, y + 0.6, 0.7, '#8b8d90')
    g.planta(x, y, 'cazahuate')
  }
  // Los dos que flanquean el andador de la entrada. Van aquí porque entre muro y pavimento el mapa no los planta.
  g.planta(16.8, 4, 'huizache')
  g.planta(27.2, 4, 'huizache')

  paneles(
    [-0.573576, 0.819152],
    [0.819152, 0.573576],
    [
      [30.5, 15, 43, 42],
      [30.5, 53, 43, 67],
      [1.5, 49, 29, 67],
      [1.5, 69, 13, 83],
    ],
    H,
  )
  return g.fin(ANCHO_DE_ANAHUAC_A)
}

/**
 * Planta del Edificio B, la huella de datos abiertos: x corre al oriente, y al fondo, y el frente (y = 0) mira al sur,
 * a la capilla.
 */
export const PLANTA_ANAHUAC_B = [
  [0, 0],
  [53, 0],
  [53, 20],
  [36, 20],
  [36, 37],
  [19, 37],
  [19, 24],
  [0, 24],
] as const

/**
 * El Edificio B: dos plantas blancas, la entrada de cristal remetida entre dos pilastras de cantera, a sus lados dos
 * volúmenes más altos con marco, cuatro ventanas por planta en cada ala, la nave de atrás con un paño ciego y paneles
 * en el techo poniente. Sin letras ni escultura. El sótano que asoma al oriente no se dibuja: el suelo es plano.
 */
function modeloAnahuacB(): ModeloCasa {
  const g = new Malla()
  const { ventana, dosPlantas, franja, paneles } = piezasDeCampus(g)
  const H = 2 * PISO
  const ALTO = H + 1.5
  type P2 = readonly [number, number]
  const lado = (i: number): readonly [P2, P2] => [
    PLANTA_ANAHUAC_B[i] as P2,
    PLANTA_ANAHUAC_B[(i + 1) % PLANTA_ANAHUAC_B.length] as P2,
  ]
  const cerrar = (planta: readonly P2[], z0: number, z1: number): void => {
    g.muros(planta, z0, z1, CAMPUS_MURO)
    planta.forEach((p, i) => {
      franja(p, planta[(i + 1) % planta.length] as P2, [z1 - 0.28, z1], CAMPUS_REMATE)
    })
  }

  // El frente lleva la entrada remetida 1,5 m.
  cerrar([[0, 0], [20, 0], [20, 1.5], [33, 1.5], [33, 0], ...PLANTA_ANAHUAC_B.slice(1)], 0, H)
  for (const [x0, y0, x1, y1] of [
    [0, 0, 14, 8],
    [0, 8, 19, 24],
    [19, 8, 36, 37],
    [36, 8, 39, 20],
    [39, 0, 53, 20],
    [20, 0, 33, 8],
  ] as const)
    g.caja(x0, y0, H - 0.05, x1, y1, H, CAMPUS_AZOTEA)

  // Los dos volúmenes que enmarcan la entrada, con su marco de cantera de piso a techo.
  for (const x0 of [14, 33] as const) {
    cerrar(
      [
        [x0, 0],
        [x0 + 6, 0],
        [x0 + 6, 8],
        [x0, 8],
      ],
      H,
      ALTO,
    )
    g.caja(x0, 0, ALTO - 0.05, x0 + 6, 8, ALTO, CAMPUS_AZOTEA)
    g.pano([x0, 0], [x0 + 6, 0], [0.7, 5.3], [0.8, 6.7], CAMPUS_CANTERA, 0.03)
    g.pano([x0, 0], [x0 + 6, 0], [1.1, 4.9], [1.1, 6.4], CAMPUS_MURO, 0.05)
  }
  // El poniente, dos ventanas por planta; el oriente, el ventanal de cuadrícula arriba del paño blanco.
  for (const x of [15.8, 18.2])
    for (const z of [1.4, 4]) ventana([0, -0.02], [53, -0.02], x, 1.5, [z, z + 1.8])
  g.pano([33, 0], [39, 0], [1.3, 4.7], [3.4, 6.2], CAMPUS_VIDRIO, 0.07, Material.vidrio)
  for (const x of [2.15, 3, 3.85])
    g.pano([33, 0], [39, 0], [x - 0.04, x + 0.04], [3.4, 6.2], '#2f2b29', 0.09)
  for (const z of [4.35, 5.25])
    g.pano([33, 0], [39, 0], [1.3, 4.7], [z - 0.04, z + 0.04], '#2f2b29', 0.09)

  // Cuatro ventanas por planta en cada ala del frente.
  for (const x0 of [0, 39])
    for (let k = 0; k < 4; k++)
      for (const z of [0.8, 3.6]) ventana([0, 0], [53, 0], x0 + 1.75 + 3.5 * k, 1.6, [z, z + 1.7])

  // La entrada: cristal de dos plantas con una banda naranja, dos pilastras con capitel, la trabe y tres gradas.
  const enEntrada = (c: readonly [number, number], z: P2, color: string, m: number): void => {
    g.pano([20, 1.5], [33, 1.5], c, z, color, m)
  }
  g.pano([20, 1.5], [33, 1.5], [0.3, 12.7], [0.45, 5.6], CAMPUS_VIDRIO, 0.05, Material.vidrio)
  for (let c = 2.4; c < 12; c += 2.1) enEntrada([c, c + 0.08], [0.45, 5.6], '#d9d6cf', 0.07)
  enEntrada([0.3, 12.7], [4.7, 5.6], '#dd6b2f', 0.09)
  enEntrada([5.4, 7.6], [0.45, 2.8], '#1f242a', 0.11)
  for (const x of [24.3, 28.7]) {
    g.caja(x - 0.35, -0.1, 0, x + 0.35, 1.5, 5.75, CAMPUS_CANTERA)
    g.caja(x - 0.5, -0.2, 5.45, x + 0.5, 1.5, 5.75, CAMPUS_REMATE)
  }
  g.caja(20, 0, 5.6, 33, 1.5, H, CAMPUS_MURO)
  franja([20, 0], [33, 0], [H - 0.28, H], CAMPUS_REMATE)
  for (const [y0, y1, z] of [
    [-2.4, -1.6, 0.15],
    [-1.6, -0.8, 0.3],
    [-0.8, 1.5, 0.45],
  ] as const)
    g.caja(21, y0, 0, 32, y1, z, CAMPUS_CANTERA, { detalle: true })

  // Los costados y el fondo de las alas, con dos plantas de ventanas.
  for (const i of [1, 2, 6, 7]) dosPlantas(...lado(i), 1.8, 4)
  // La nave de atrás: ventanas altas y una puerta al oriente, y el paño ciego del fondo.
  const [op, oq] = lado(3)
  for (let c = 6; c < 16; c += 2) ventana(op, oq, c, 1.1, [3.8, 5])
  g.pano(op, oq, [2, 4], [0, 2.6], '#2b3138', 0.05)
  const [np, nq] = lado(4)
  g.pano(np, nq, [2, 15], [1.2, 5.2], '#a9aaa8', 0.04)

  paneles([0.819152, 0.573576], [0.573576, -0.819152], [[1, 2, 13, 23]], H)
  return g.fin(ANCHO_DE_ANAHUAC_B)
}

/**
 * Planta del Edificio C, la huella de datos abiertos: dos naves largas unidas por dos cuerpos, con un patio cerrado y
 * un patio abierto en cada punta. x corre al poniente, y al fondo, y el frente (y = 0) mira al norte, a la explanada.
 */
export const PLANTA_ANAHUAC_C = [
  [0, 0],
  [84, 0],
  [84, 13],
  [72, 13],
  [72, 28],
  [84, 28],
  [84, 41],
  [0, 41],
  [0, 28],
  [16, 28],
  [16, 13],
  [0, 13],
] as const
export const PATIO_ANAHUAC_C = [
  [32, 13],
  [55, 13],
  [55, 28],
  [32, 28],
] as const

/**
 * El Edificio C: al frente una nave de cuatro niveles (el sótano asoma entero), al fondo otra de cinco y entre ellas dos
 * cuerpos de cuatro, con el patio central sin techo y uno con césped en cada punta. Al frente, pilastras y paños de
 * cantera, el acceso enmarcado al final de una escalinata, dos escaleras menores y la velaria de la punta poniente.
 * Paneles en las dos naves. Sin letras ni escultura.
 */
function modeloAnahuacC(): ModeloCasa {
  const g = new Malla()
  const { ventana, franja, paneles } = piezasDeCampus(g)
  const H = 4 * PISO
  /** La nave del fondo lleva un piso más. */
  const ALTA = 5 * PISO
  const PAÑO = '#e7e4dc'
  const PILASTRA = '#f8f6f1'
  const ESCALON = '#cfcbc1'
  /** Alféizar y dintel de las ventanas de cada nivel, del sótano hacia arriba. */
  const NIVELES = [
    [0.7, 2.3],
    [3.6, 5.4],
    [6.6, 8.4],
    [9.6, 11.4],
    [12.6, 14.4],
  ] as const
  type P2 = readonly [number, number]
  const cuerpo = (planta: readonly P2[], alto: number): void => {
    g.muros(planta, 0, alto, CAMPUS_MURO)
    planta.forEach((p, i) => {
      franja(p, planta[(i + 1) % planta.length] as P2, [alto - 0.28, alto], CAMPUS_REMATE)
    })
  }
  const azotea = (x0: number, y0: number, x1: number, y1: number, alto: number): void =>
    g.caja(x0, y0, alto - 0.05, x1, y1, alto, CAMPUS_AZOTEA)
  /** Ventanas oscuras sin marco a lo largo del muro p-q, en los centros `cs` y los niveles [desde, hasta). */
  const filas = (p: P2, q: P2, cs: readonly number[], w: number, desde = 0, hasta = 4): void => {
    for (const c of cs)
      for (const [z0, z1] of NIVELES.slice(desde, hasta))
        g.pano(p, q, [c - w / 2, c + w / 2], [z0, z1], CAMPUS_VIDRIO, 0.07, Material.vidrio)
  }
  const cada = (desde: number, hasta: number, paso: number): number[] => {
    const cs: number[] = []
    for (let c = desde; c <= hasta; c += paso) cs.push(c)
    return cs
  }

  // La nave del frente, los dos cuerpos que la unen con la del fondo y la del fondo.
  for (const [x0, y0, x1, y1, alto] of [
    [0, 0, 84, 13, H],
    [16, 13, 32, 28, H],
    [55, 13, 72, 28, H],
    [0, 28, 84, 41, ALTA],
  ] as const) {
    cuerpo(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      alto,
    )
    azotea(x0, y0, x1, y1, alto)
  }

  // El frente: paño de cantera entre pilastras, con sus ventanas angostas, de a dos o sueltas.
  const [fp, fq]: [P2, P2] = [
    [0, 0],
    [84, 0],
  ]
  g.pano(fp, fq, [0.2, 74], [0, H - 0.3], PAÑO, 0.03)
  for (const x of [
    0.2, 4.75, 9.5, 14.25, 19, 25, 29.3, 33.6, 38, 48, 51, 54, 57, 63, 65.75, 68.5, 71.25, 74,
  ])
    g.pano(fp, fq, [x - 0.2, x + 0.2], [0, H - 0.3], PILASTRA, 0.09)
  filas(
    fp,
    fq,
    [2.4, 7.1, 11.9, 16.6, 27.15, 31.45, 35.8].flatMap((c) => [c - 0.65, c + 0.65]),
    0.9,
  )
  filas(fp, fq, [49.5, 52.5, 55.5, 64.4, 67.1, 69.9, 72.6], 1.2)
  filas(fp, fq, [77, 81], 1.6)
  // Las dos escaleras menores, cada una con su puerta y los ventanales anchos encima.
  for (const x of [22, 60]) {
    filas(fp, fq, [x], 3.6, 2)
    g.pano(fp, fq, [x - 1.3, x + 1.3], [3, 5.4], CAMPUS_VIDRIO, 0.11, Material.vidrio)
  }
  // El acceso central: marco de cantera, tres ventanas en dos niveles y la puerta de cristal.
  g.pano(fp, fq, [38.4, 47.6], [5.8, 11.9], CAMPUS_CANTERA, 0.1)
  g.pano(fp, fq, [38.9, 47.1], [6.2, 11.6], CAMPUS_MURO, 0.12)
  for (const c of [40.4, 43, 45.6])
    for (const [z0, z1] of NIVELES.slice(2, 4))
      g.pano(fp, fq, [c - 1.05, c + 1.05], [z0, z1], CAMPUS_VIDRIO, 0.14, Material.vidrio)
  g.pano(fp, fq, [38.9, 47.1], [3, 5.6], CAMPUS_VIDRIO, 0.12, Material.vidrio)
  g.pano(fp, fq, [42, 44], [3, 5], '#1f242a', 0.14)
  g.caja(38, 0, H, 48, 0.8, H + 0.6, CAMPUS_MURO)

  // Las escalinatas suben al primer nivel, con un pretil blanco a cada lado.
  for (const [x, abajo, arriba, largo] of [
    [43, 6, 4.5, 7],
    [22, 2.2, 2.2, 6],
    [60, 2.2, 2.2, 6],
  ] as const) {
    for (let k = 0; k < 6; k++) {
      const medio = abajo + ((arriba - abajo) * k) / 5
      const y = -largo + (k * largo) / 6
      g.caja(x - medio, y, 0, x + medio, y + largo / 6, 0.5 * (k + 1), ESCALON, { detalle: true })
    }
    for (const lado of [-1, 1]) {
      const [a, b] = [x + lado * (abajo + 0.3), x + lado * (arriba + 0.3)]
      for (const cara of [1, -1]) {
        const P = [
          [a, -largo, 0],
          [b, 0, 0],
          [b, 0, 3.9],
          [a, -largo, 0.9],
        ] as const
        g.plano(cara === lado ? P : [P[1], P[0], P[3], P[2]], [cara, 0, 0], PILASTRA, 0, [largo, 2])
      }
    }
  }

  // La velaria de la punta poniente, sobre cuatro postes.
  for (const [x, y, z] of [
    [70.5, -7, 3],
    [81, -7, 4.2],
    [81, -1, 3],
    [70.5, -1, 4.2],
  ] as const)
    g.caja(x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, z, '#d8d8d4', { detalle: true })
  g.plano(
    [
      [70.5, -7, 3],
      [81, -7, 4.2],
      [81, -1, 3],
      [70.5, -1, 4.2],
    ],
    [0, 0, 1],
    '#f6f5f1',
    0,
    [10.5, 6],
  )

  // El fondo, con sus cinco niveles; el quinto asoma además sobre los cuerpos.
  filas([84, 41], [0, 41], cada(2.5, 82, 3.6), 1.3, 0, 5)
  filas([16, 28], [32, 28], cada(2, 14, 3), 1.4, 4, 5)
  filas([55, 28], [72, 28], cada(2.5, 15, 3), 1.4, 4, 5)
  // El patio cerrado.
  filas([55, 13], [32, 13], cada(2.5, 21, 3.6), 1.4)
  filas([32, 28], [55, 28], cada(2.5, 21, 3.6), 1.4, 0, 5)
  filas([32, 13], [32, 28], cada(2.5, 13, 3.4), 1.4)
  filas([55, 28], [55, 13], cada(2.5, 13, 3.4), 1.4)

  // Los patios de las puntas, iguales: césped a los lados de un andador, ventanas con marco de cantera y puertas al
  // fondo, bajo tres niveles.
  for (const [x0, x1, y0, y1, fondo] of [
    [0, 16, 13, 28, 16],
    [72, 84, 13, 28, 72],
  ] as const) {
    const medio = (y0 + y1) / 2
    for (const [a, b] of [
      [y0 + 0.4, medio - 2.5],
      [medio + 2.5, y1 - 0.4],
    ] as const) {
      g.caja(x0 + 0.6, a, 0, x1 - 0.6, b, 0.05, '#8d9c58', { detalle: true })
      for (const k of [0.2, 0.5, 0.8])
        g.planta(
          x0 + (x1 - x0) * k,
          a < medio ? a + 0.7 : b - 0.7,
          k === 0.5 ? 'tronadora' : 'salvia',
          0.6,
        )
    }
    const largo = x1 - x0
    // Los muros de las naves (al norte y al sur del patio) y el del cuerpo que las une, mirando hacia afuera.
    const norte: [P2, P2] = [
      [x1, y0],
      [x0, y0],
    ]
    const sur: [P2, P2] = [
      [x0, y1],
      [x1, y1],
    ]
    const atras: [P2, P2] =
      fondo === x1
        ? [
            [x1, y1],
            [x1, y0],
          ]
        : [
            [x0, y0],
            [x0, y1],
          ]
    for (const [[p, q], pisos] of [
      [norte, 4],
      [sur, 5],
    ] as const)
      for (const [z0, z1] of NIVELES.slice(0, pisos))
        for (let k = 0; k < 3; k++) ventana(p, q, ((k + 0.5) * largo) / 3, 1.4, [z0, z1])
    const ancho = y1 - y0
    for (let k = 0; k < 4; k++)
      for (const [z0, z1] of NIVELES.slice(1, 4))
        ventana(...atras, ((k + 0.5) * ancho) / 4, 2.2, [z0, z1])
    ventana(...atras, ancho / 2, 4.4, [0.18, 2.6])
    for (const c of [ancho / 8, (ancho * 7) / 8]) ventana(...atras, c, 2.2, [0.18, 2.6])
  }

  // Paneles solares en las dos naves.
  const [E, S]: [P2, P2] = [
    [-0.819152, -0.573576],
    [-0.573576, 0.819152],
  ]
  paneles(E, S, [[1.5, 1, 69, 12]], H)
  paneles(E, S, [[1.5, 29, 82, 40]], ALTA)
  return g.fin(ANCHO_DE_ANAHUAC_C)
}

/**
 * El Edificio IDEA: al norte, las bandas de cristal, la franja del mural (lisa, sin figuras ni letras) y el volado con su
 * marco; al poniente, la franja naranja y las ventanas angostas; en el patio, galerías, el atrio de cristal, la pérgola y
 * la escalinata que sube al segundo nivel desde el estacionamiento. Sin letras ni escudos.
 */
function modeloAnahuacIDEA(): ModeloCasa {
  const g = new Malla()
  const { ventana, franja } = piezasDeCampus(g)
  const H = 4 * PISO
  const NARANJA = '#d9682a'
  const HIERRO = '#2f2b29'
  const LOSA = '#d9c7a3'
  const NIVELES = [
    [0.7, 2.5],
    [3.6, 5.5],
    [6.6, 8.5],
    [9.6, 11.4],
  ] as const
  type P2 = readonly [number, number]
  const cuerpo = (planta: readonly P2[], alto: number): void => {
    g.muros(planta, 0, alto, CAMPUS_MURO)
    planta.forEach((p, i) => {
      franja(p, planta[(i + 1) % planta.length] as P2, [alto - 0.28, alto], CAMPUS_REMATE)
    })
  }
  const azotea = (x0: number, y0: number, x1: number, y1: number, alto: number): void =>
    g.caja(x0, y0, alto - 0.05, x1, y1, alto, CAMPUS_AZOTEA)
  const vidrio = (p: P2, q: P2, t: P2, z: P2, fuera = 0.07): void =>
    g.pano(p, q, t, z, CAMPUS_VIDRIO, fuera, Material.vidrio)
  /** Ventanas oscuras sin marco a lo largo del muro p-q, en los centros `cs` y los niveles [desde, hasta). */
  const filas = (p: P2, q: P2, cs: readonly number[], w: number, desde = 0, hasta = 4): void => {
    for (const c of cs)
      for (const [z0, z1] of NIVELES.slice(desde, hasta))
        vidrio(p, q, [c - w / 2, c + w / 2], [z0, z1])
  }
  const cada = (desde: number, hasta: number, paso: number): number[] => {
    const cs: number[] = []
    for (let c = desde; c <= hasta; c += paso) cs.push(c)
    return cs
  }

  cuerpo(PLANTA_ANAHUAC_IDEA, H)
  azotea(0, 0, 52, 14, H)
  azotea(0, 14, 13.5, 43, H)
  azotea(38.5, 14, 52, 43, H)
  for (const [i, cubo] of CUBOS_ANAHUAC_IDEA.entries()) {
    cuerpo(cubo, 2 * PISO)
    const [[x0, y0], , [x1, y1]] = cubo
    azotea(x0, y0, x1, y1, 2 * PISO)
    // Sus ventanas angostas y altas, y la puerta, al sur.
    const s: [P2, P2] = [
      [x1, y1],
      [x0, y1],
    ]
    for (const c of i === 0 ? [3, 5, 7] : [4, 6, 8]) vidrio(...s, [c - 0.3, c + 0.3], [0.8, 5])
    g.pano(...s, [10, 11.8], [0, 2.4], HIERRO, 0.07)
  }
  // El barandal de cristal sobre el cubo poniente.
  for (const [p, q, l] of [
    [[52, 52], [33, 52], 19],
    [[52, 43], [52, 52], 9],
  ] as const)
    g.pano(p, q, [0, l], [6, 7], '#a9bcc4', 0.02, Material.vidrio)

  // El patio: la losa sobre el primer nivel, con su banda clara y la vegetación.
  cuerpo(LOSA_ANAHUAC_IDEA, PISO)
  azotea(13.5, 14, 38.5, 43, PISO)
  azotea(13.5, 43, 33, 46, PISO)
  g.caja(13.5, 14, PISO - 0.01, 38.5, 43, PISO + 0.01, LOSA)
  g.caja(13.5, 43, PISO - 0.01, 33, 46, PISO + 0.01, LOSA)
  g.caja(15, 24, PISO, 33, 28, PISO + 0.03, '#d8b57a', { detalle: true })
  for (const x of [19, 24, 29]) for (const y of [31, 37]) g.planta(x, y, 'salvia', 0.6, PISO)
  // La escalinata desde el estacionamiento hasta el segundo nivel.
  for (let k = 0; k < 6; k++)
    g.caja(18, 46 + k * 1.5, 0, 29, 47.5 + k * 1.5, PISO - k * 0.5, '#cfcbc1', { detalle: true })
  for (const x of [17.4, 29])
    for (let k = 0; k < 3; k++)
      g.caja(x, 46 + k * 3, 0, x + 0.6, 49 + k * 3, PISO + 0.8 - k, CAMPUS_MURO)

  // El frente norte. El tramo oriente es un muro liso.
  const n: [P2, P2] = [
    [0, 0],
    [52, 0],
  ]
  for (const [z0, z1] of NIVELES.slice(1)) vidrio(...n, [13.8, 41], [z0 - 0.2, z1 + 0.2])
  for (const x of cada(16.4, 40, 2.6))
    g.pano(...n, [x - 0.07, x + 0.07], [3.4, 11.6], CAMPUS_MURO, 0.09)
  g.pano(...n, [16.6, 43.5], [0, 3.1], NARANJA, 0.1)
  for (const [a, b] of [
    [23, 30],
    [36, 41],
  ] as const)
    vidrio(...n, [a, b], [1.1, 2.6], 0.12)
  g.pano(...n, [13.6, 16.2], [0, 2.6], HIERRO, 0.07)
  // La punta poniente, con sus ventanas angostas y los paños arena entre niveles.
  filas(...n, [43.8, 46, 48.2, 50.4], 0.9, 0, 4)
  for (const z of [2.9, 5.9, 8.9]) g.pano(...n, [44.6, 49.6], [z - 0.3, z + 0.4], '#d3c7b0', 0.09)

  // El volado: la caja de cristal del tercer nivel y, encima, el marco que sale sobre la azotea.
  g.caja(21, -4, 5.8, 35, 0, 9.2, CAMPUS_MURO)
  vidrio([21, -4], [35, -4], [0.3, 13.7], [6.2, 8.8])
  vidrio([35, -4], [35, 0], [0.3, 3.7], [6.2, 8.8])
  vidrio([21, 0], [21, -4], [0.3, 3.7], [6.2, 8.8])
  for (const x of cada(2.3, 12, 2.3))
    g.pano([21, -4], [35, -4], [x - 0.07, x + 0.07], [6.2, 8.8], CAMPUS_MURO, 0.09)
  g.caja(18, -5, 9.2, 38, 0, 9.5, CAMPUS_MURO)
  g.caja(18, -6, 9.2, 19.2, 0, 12.6, CAMPUS_MURO)
  g.caja(18, -6, 12.6, 38, 16, 13.6, CAMPUS_MURO)
  // Cierra el hueco entre la azotea y la losa del marco, que si no flota.
  g.caja(18, 0, H, 38, 16, 12.6, CAMPUS_MURO)
  azotea(18, -6, 38, 16, 13.65)
  vidrio(...n, [20, 36], [9.6, 12.2], 0.12)
  g.pano([19.2, -5], [38, -5], [0, 18.8], [9.5, 10.5], '#a9bcc4', 0.02, Material.vidrio)

  // Poniente: un tramo de ventanas, la franja naranja y las ventanas angostas, altas en el primer nivel.
  const p: [P2, P2] = [
    [52, 0],
    [52, 43],
  ]
  filas(...p, [2.5, 5, 7.5], 1.1)
  g.pano(...p, [10.4, 13.6], [0, H - 0.3], NARANJA, 0.05)
  g.pano(...p, [11.6, 12.4], [0, H - 0.3], '#8d939b', 0.08)
  const angostas = cada(16.5, 41, 2.7)
  filas(...p, angostas, 0.9, 1)
  for (const c of angostas) vidrio(...p, [c - 0.3, c + 0.3], [0.3, 2.8])
  g.pano([52, 43], [52, 52], [2, 2.6], [0.8, 5], CAMPUS_VIDRIO, 0.07, Material.vidrio)
  g.pano([52, 43], [52, 52], [5, 5.6], [0.8, 5], CAMPUS_VIDRIO, 0.07, Material.vidrio)
  // Oriente.
  filas([0, 43], [0, 0], cada(2.5, 41, 3.2), 1)
  // Las puntas sur de las alas, sobre los cubos.
  filas([13.5, 43], [0, 43], [3.4, 10], 1.4, 2)
  filas([52, 43], [38.5, 43], [3.4, 10], 1.4, 2)

  // Patio, ala oriente: dos niveles de galería con sus columnas y barandal, y ventanas arriba.
  const e: [P2, P2] = [
    [13.5, 14],
    [13.5, 43],
  ]
  for (const z of [3.1, 6.2]) {
    g.pano(...e, [0.6, 28.4], [z, z + 2.4], '#6f6a64', 0.04)
    g.pano(...e, [0.6, 28.4], [z + 0.85, z + 1], HIERRO, 0.1)
  }
  for (const c of cada(0.8, 29, 4.6))
    g.pano(...e, [c - 0.25, c + 0.25], [3, 8.8], CAMPUS_MURO, 0.12)
  filas(...e, cada(2.5, 28, 3.2), 0.9, 3)
  // Patio, ala poniente, y su pérgola sobre el primer paso.
  filas([38.5, 43], [38.5, 14], cada(2.2, 27, 3.1), 1.4, 1)
  for (const y of cada(17, 40, 2)) g.caja(33.8, y, 5.8, 38.5, y + 0.9, 6, '#8d8578')
  for (const y of [17, 25, 33, 40.7])
    g.caja(33.8, y, PISO, 34, y + 0.2, 5.8, HIERRO, { detalle: true })
  // Patio, barra norte: el atrio de cristal y ventanas a los lados.
  const s: [P2, P2] = [
    [38.5, 14],
    [13.5, 14],
  ]
  vidrio(...s, [9, 22.5], [3.2, 11.6])
  for (const c of cada(11.25, 20.5, 2.25))
    g.pano(...s, [c - 0.07, c + 0.07], [3.2, 11.6], CAMPUS_MURO, 0.09)
  for (const c of [2.5, 6]) for (const [z0, z1] of NIVELES.slice(1)) ventana(...s, c, 2, [z0, z1])
  return g.fin(ANCHO_DE_ANAHUAC_IDEA)
}

/**
 * El Centro de Liderazgo: cuatro pisos de cristal ceñidos por franjas naranjas, terrazas con barandal y la escalinata
 * que sube en diagonal al segundo piso. Arriba, el tragaluz triangular y el cuerpo de la azotea. Sin letras ni carteles.
 */
function modeloLiderazgo(): ModeloCasa {
  const g = new Malla()
  const { largo } = piezasDeCampus(g)
  const H = 4 * PISO
  const NARANJA = '#ff9a45'
  const ESCALON = '#8f8d89'
  const BARANDAL = '#a9bcc4'
  type P2 = readonly [number, number]
  const lados = PLANTA_LIDERAZGO.length
  const esquina = (i: number): P2 => PLANTA_LIDERAZGO[(i + lados) % lados] as P2
  const afuera = (p: P2, q: P2): P2 => [(q[1] - p[1]) / largo(p, q), (p[0] - q[0]) / largo(p, q)]
  /** La planta corrida `d` metros hacia fuera. */
  const corrida = (d: number): P2[] =>
    PLANTA_LIDERAZGO.map((p, i): P2 => {
      const a = afuera(esquina(i - 1), p)
      const b = afuera(p, esquina(i + 1))
      const k = d / (1 + a[0] * b[0] + a[1] * b[1])
      return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]
    })

  /** Un cuadro de la escalinata, a `s` metros del pie subiendo y a `t` a la derecha del eje. */
  const paso = (s: number, t: number): P2 => [
    1.93 + (s + t) * Math.SQRT1_2,
    6.93 + (s - t) * Math.SQRT1_2,
  ]
  const huella = (s0: number, s1: number, t0: number, t1: number): P2[] => [
    paso(s0, t0),
    paso(s0, t1),
    paso(s1, t1),
    paso(s1, t0),
  ]
  // La escalinata entra en un hueco de tres pisos abierto en la esquina nororiente: ahí se cortan el muro, las dos primeras
  // franjas y los balcones. `oriente` y `norte` son donde el hueco parte los dos lados de esa esquina.
  const HUECO = 2.75
  const oriente = paso(10 + HUECO, -HUECO)
  const norte = paso(10.09, HUECO)
  const fondo: [P2, P2] = [paso(15, -HUECO), paso(15, HUECO)]
  /** Los lados de los tres primeros pisos, con los dos de la esquina recortados. */
  const abajo = PLANTA_LIDERAZGO.map((_, i): [P2, P2] =>
    i === 6 ? [esquina(6), oriente] : i === 7 ? [norte, esquina(8)] : [esquina(i), esquina(i + 1)],
  )
  g.muros([...PLANTA_LIDERAZGO.slice(0, 7), oriente, ...fondo, norte], 0, 3 * PISO, CAMPUS_MURO)
  g.prisma(PLANTA_LIDERAZGO, 3 * PISO, H, CAMPUS_MURO, CAMPUS_AZOTEA)

  /** Las filas de cristal de un lado y sus montantes, de `z0` a `z1`. */
  const acristala = (
    [p, q]: [P2, P2],
    filas: readonly (readonly [number, number])[],
    z0: number,
    z1: number,
  ): void => {
    const l = largo(p, q)
    for (const fila of filas)
      g.pano(p, q, [0.8, l - 0.8], fila, CAMPUS_VIDRIO, 0.06, Material.vidrio)
    const n = Math.round((l - 1.6) / 2.6)
    for (let k = 1; k < n; k++) {
      const c = 0.8 + (k * (l - 1.6)) / n
      g.pano(p, q, [c - 0.06, c + 0.06], [z0, z1], CAMPUS_MURO, 0.08)
    }
  }
  for (const [i, lado] of abajo.entries()) {
    acristala(
      lado,
      [
        [0.2, 2.6],
        [3.4, 5.5],
        [6.5, 8.5],
      ],
      0.2,
      8.5,
    )
    acristala([esquina(i), esquina(i + 1)], [[9.4, 11]], 9.4, 11)
  }
  // Al suroriente la planta baja es un muro blanco.
  const [u, v] = [esquina(5), esquina(6)]
  g.pano(u, v, [0, largo(u, v)], [0, 2.6], CAMPUS_MURO, 0.12)

  // Las franjas naranjas: una en cada piso y el remate de la azotea, la más ancha. Las dos primeras van por tramos, porque
  // en la esquina las interrumpe la escalinata.
  for (const [z0, z1, d] of [
    [2.6, PISO, 0.45],
    [5.5, 2 * PISO, 0.55],
  ] as const) {
    const borde = corrida(d)
    for (const [i, [p, q]] of abajo.entries()) {
      const n = afuera(p, q)
      const desde: P2 = i === 7 ? [p[0] + n[0] * d, p[1] + n[1] * d] : (borde[i] as P2)
      const hasta: P2 =
        i === 6 ? [q[0] + n[0] * d, q[1] + n[1] * d] : (borde[(i + 1) % lados] as P2)
      g.prisma([p, desde, hasta, q], z0, z1, NARANJA)
    }
  }
  g.prisma(corrida(0.7), 8.5, 3 * PISO, NARANJA)
  g.prisma(corrida(0.9), 11, H, NARANJA, CAMPUS_AZOTEA)
  g.muros(corrida(0.9), H, H + 0.3, NARANJA)

  /** Un balcón que sale `d` metros del lado, con su losa a `z` y su barandal de cristal. */
  const balcon = ([p, q]: [P2, P2], d: number, z: number): void => {
    const n = afuera(p, q)
    const [a, b]: [P2, P2] = [
      [p[0] + n[0] * d, p[1] + n[1] * d],
      [q[0] + n[0] * d, q[1] + n[1] * d],
    ]
    g.prisma([p, a, b, q], z - 0.45, z + 0.05, NARANJA)
    g.pano(a, b, [0, largo(a, b)], [z + 0.05, z + 1.1], BARANDAL, 0, Material.vidrio)
  }
  // Al oriente en el segundo piso y el tercero; al norte y nororiente en el tercero; al suroriente, en el tercero.
  balcon(abajo[6] as [P2, P2], 1.6, PISO)
  for (const i of [0, 5, 6, 7]) balcon(abajo[i] as [P2, P2], 1.2, 2 * PISO)

  // La escalinata: doce peldaños hasta el segundo piso, ya dentro del hueco, y el descanso frente a la puerta.
  for (let k = 0; k < 12; k++)
    g.prisma(
      huella((k * 13) / 12, ((k + 1) * 13) / 12, -2.5, 2.5),
      0,
      ((k + 1) * PISO) / 12,
      ESCALON,
    )
  g.prisma(huella(13, 15, -2.5, 2.5), 0, PISO, ESCALON)
  for (const fila of [
    [PISO, PISO + 2.6],
    [6.4, 8.4],
  ] as const)
    g.pano(fondo[0], fondo[1], [0.6, 4.9], fila, '#2b2f34', 0.05)
  // Los pretiles suben con los peldaños; el de la derecha lleva su filo naranja. El izquierdo sigue hasta el edificio,
  // para que no asome el costado gris de la escalera.
  for (let k = 0; k < 3; k++) {
    const [s0, s1, alto] = [(k * 10) / 3, ((k + 1) * 10) / 3, 1.7 + k * 0.8]
    g.prisma(huella(s0, k === 2 ? 13 : s1, -3, -2.5), 0, alto, CAMPUS_MURO)
    g.prisma(huella(s0, s1, 2.5, 3), 0, alto - 0.6, CAMPUS_MURO)
    g.prisma(huella(s0, s1, 2.5, 3), alto - 0.6, alto, NARANJA)
  }
  // Las pilastras blancas que enmarcan el hueco y suben hasta la azotea.
  for (const [lado, desde, z0, z1] of [
    [abajo[6] as [P2, P2], 'fin', 0, 3 * PISO],
    [abajo[7] as [P2, P2], 'inicio', 0, 3 * PISO],
    [[esquina(6), esquina(7)] as [P2, P2], 'fin', 3 * PISO, 11],
    [[esquina(7), esquina(8)] as [P2, P2], 'inicio', 3 * PISO, 11],
  ] as const) {
    const l = largo(lado[0], lado[1])
    g.pano(lado[0], lado[1], desde === 'fin' ? [l - 1.6, l] : [0, 1.6], [z0, z1], CAMPUS_MURO, 0.14)
  }

  // La azotea: el tragaluz triangular, el remate de la escalera con su tapa naranja y los equipos.
  g.prisma(
    [
      [26, 13.5],
      [26, 28.5],
      [18.5, 21],
    ],
    H,
    H + 0.6,
    CAMPUS_MURO,
    '#5b7384',
  )
  g.caja(47, 19, H, 55, 29, H + 2.4, CAMPUS_MURO)
  g.caja(46.7, 18.7, H + 2.4, 55.3, 29.3, H + 2.9, NARANJA)
  for (const [x, y] of [
    [33, 33],
    [38, 36],
    [43, 31],
  ] as const)
    g.caja(x, y, H, x + 2.4, y + 1.8, H + 0.9, '#c9c8c4', { detalle: true })
  return g.fin(ANCHO_DE_LIDERAZGO)
}

/**
 * El Edificio ABI: cuatro pisos, un quinto que vuela por los cuatro lados con terraza en las puntas, los escalones
 * redondeados del oriente sobre la nave de dos pisos, la explanada de su azotea, la escalinata que sube a ella y la torre de
 * cristal de la escalera al poniente. El sótano del lado bajo no se representa.
 */
function modeloAnahuacABI(): ModeloCasa {
  const g = new Malla()
  const { largo } = piezasDeCampus(g)
  const BARANDAL = '#a9bcc4'
  const PISO_EXPLANADA = 2 * PISO
  type P2 = readonly [number, number]
  /** Un rectángulo de esquinas redondeadas, de radio `r`. */
  const redondo = (x0: number, y0: number, x1: number, y1: number, r: number): P2[] =>
    (
      [
        [x1 - r, y0 + r, -90],
        [x1 - r, y1 - r, 0],
        [x0 + r, y1 - r, 90],
        [x0 + r, y0 + r, 180],
      ] as const
    ).flatMap(([cx, cy, desde]) =>
      [0, 30, 60, 90].map((paso): P2 => {
        const a = ((desde + paso) * Math.PI) / 180
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
      }),
    )
  /** Un ventanal sobre el muro de `p` a `q`, de `t0` a `t1`, con un piso de cristal por fila y montantes cada `modulo`. */
  const ventanal = (
    p: P2,
    q: P2,
    [t0, t1]: readonly [number, number],
    filas: readonly (readonly [number, number])[],
    modulo = 2,
  ): void => {
    for (const fila of filas) g.pano(p, q, [t0, t1], fila, CAMPUS_VIDRIO, 0.06, Material.vidrio)
    const [z0, z1] = [(filas[0] as readonly [number, number])[0], (filas.at(-1) as P2)[1]]
    const n = Math.max(1, Math.round((t1 - t0) / modulo))
    for (let k = 0; k <= n; k++) {
      const c = t0 + (k * (t1 - t0)) / n
      g.pano(p, q, [c - 0.07, c + 0.07], [z0, z1], CAMPUS_MURO, 0.08)
    }
  }
  /** Los muros de un volumen curvo, todo de cristal, con un montante en cada quiebre. Lo que queda dentro de la torre no. */
  const cortina = (P: readonly P2[], z0: number, z1: number): void => {
    g.muros(P, z0, z1, CAMPUS_MURO)
    for (let i = 0; i < P.length; i++) {
      const [p, q] = [P[i] as P2, P[(i + 1) % P.length] as P2]
      if (p[0] > 65 || q[0] > 65) ventanal(p, q, [0, largo(p, q)], [[z0 + 0.3, z1 - 0.2]], 2.4)
    }
  }
  const barandal = (p: P2, q: P2, z: number): void => {
    g.pano(p, q, [0, largo(p, q)], [z, z + 1.1], BARANDAL, 0, Material.vidrio)
  }
  const barandales = (P: readonly P2[], z: number): void => {
    for (let i = 0; i < P.length; i++) barandal(P[i] as P2, P[(i + 1) % P.length] as P2, z)
  }

  // Los dos primeros pisos, algo remetidos al poniente; el tercero y el cuarto salen más.
  g.muros(redondo(12, 3, 66, 30, 1), 0, PISO_EXPLANADA, CAMPUS_MURO)
  g.muros(redondo(10, 3, 66, 30, 1), PISO_EXPLANADA, 3 * PISO, CAMPUS_MURO)
  g.muros(redondo(9, 3, 66, 30, 1), 3 * PISO, 11.2, CAMPUS_MURO)
  const pisos = [
    [0.4, 2.6],
    [3.4, 5.6],
    [6.4, 8.6],
    [9.4, 11.1],
  ] as const
  // Al norte, ventanales corridos con su repisa en cada piso.
  ventanal([65, 30], [13.5, 30], [0, 51.5], pisos, 1.9)
  for (const z of [PISO, 2 * PISO, 3 * PISO])
    g.caja(12, 30, z - 0.25, 66, 30.7, z + 0.05, CAMPUS_MURO)
  // Al sur, el mural naranja, sin figura, con los triángulos que se le desprenden por las orillas.
  g.pano([12, 3], [66, 3], [13, 25], [0, 11.1], '#e8762c', 0.04)
  g.pano([12, 3], [66, 3], [15, 17], [0, 11.1], '#5d6066', 0.05)
  g.pano([12, 3], [66, 3], [20, 23], [0, 6], '#f79a45', 0.05)
  for (const [x, z, s] of [
    [23.5, 9.5, 1.5],
    [23, 6.2, 1.1],
    [24, 2.4, 1.4],
    [22.5, 4.2, 0.8],
    [38.5, 10, 1.3],
    [39, 7.2, 1],
    [38, 4.6, 1.5],
    [40.5, 8.6, 0.8],
    [41, 2, 0.9],
  ] as const) {
    const punta: [number, number, number] = [x + s / 2, 2.95, z + s]
    g.plano([[x, 2.95, z], [x + s, 2.95, z], punta, punta], [0, -1, 0], '#e8762c', 0, [s, s])
  }
  // Ventanas altas, angostas y anchas, en los cuatro pisos, y la puerta con su marco naranja.
  for (const [z0, z1] of pisos) {
    let x = 14
    for (let k = 0; x < 63; k++) {
      const ancho = k % 3 === 1 ? 2.4 : 1.2
      if (z0 > 1 || x + ancho < 29 || x > 34)
        ventanal([x, 3], [x + ancho, 3], [0, ancho], [[z0, z1]], 1.2)
      x += ancho + 2
    }
    for (const z of [z0 - 0.4]) if (z > 1) g.caja(12, 2.75, z - 0.15, 66, 3, z, CAMPUS_MURO)
  }
  g.pano([12, 3], [66, 3], [17, 22], [0, 2.9], '#e8762c', 0.1)
  g.pano([12, 3], [66, 3], [18, 21], [0, 2.4], '#343b43', 0.12)
  // Al poniente, balcones abajo y ventanas arriba junto a la esquina del sur, y el tobogán.
  for (const z of [PISO, 2 * PISO]) {
    g.caja(10, 3, z - 0.25, 12, 11, z + 0.05, CAMPUS_MURO)
    barandal([10, 11], [10, 3], z)
  }
  ventanal([12, 11], [12, 4], [0.5, 6.5], [pisos[0], pisos[1]], 1.6)
  ventanal([10, 11], [10, 4], [0.5, 6.5], [pisos[2]], 1.6)
  ventanal([9, 11], [9, 4], [0.5, 6.5], [pisos[3]], 1.6)
  const TOBOGAN = '#f0672a'
  for (let k = 0; k < 16; k++) {
    const punto = (n: number, r: number): [number, number, number] => {
      const a = (n * Math.PI) / 5
      return [7.6 + r * Math.cos(a), 9 + r * Math.sin(a), 6.2 - (n * 5.9) / 16]
    }
    const [a, b, c, d] = [punto(k, 1.5), punto(k, 2.6), punto(k + 1, 2.6), punto(k + 1, 1.5)]
    g.plano([a, b, c, d], [0, 0, 1], TOBOGAN, 0, [1.1, 1.4])
    const alto = ([x, y, z]: [number, number, number]): [number, number, number] => [x, y, z + 0.7]
    const n = ((k + 0.5) * Math.PI) / 5
    g.plano([b, c, alto(c), alto(b)], [Math.cos(n), Math.sin(n), 0], TOBOGAN, 0, [1.6, 0.7])
  }
  g.caja(7.4, 8.8, 0, 7.8, 9.2, 6.2, CAMPUS_MURO)

  // Los escalones del oriente: el tercer piso sale sobre la explanada y la losa del cuarto sale todavía más.
  cortina(redondo(62, 4.5, 76, 25.5, 3), PISO_EXPLANADA, 3 * PISO - 0.6)
  const cuarto = redondo(62, 3, 80, 27, 6)
  g.prisma(cuarto, 3 * PISO - 0.6, 3 * PISO + 0.3, CAMPUS_MURO, CAMPUS_AZOTEA)
  barandales(cuarto, 3 * PISO + 0.3)
  cortina(redondo(62, 5, 70, 25, 3), 3 * PISO, 11.2)

  // El quinto piso: la losa volada, sus muros remetidos en las puntas, que dejan terraza, y la losa de la azotea.
  const losa = redondo(0, 0, 66, 33, 5)
  g.prisma(redondo(62, 2, 71, 28, 4), 11.2, 4 * PISO + 0.2, CAMPUS_MURO, CAMPUS_AZOTEA)
  g.prisma(losa, 11.2, 4 * PISO + 0.2, CAMPUS_MURO, CAMPUS_AZOTEA)
  g.muros(redondo(9, 1, 58, 32, 1), 4 * PISO + 0.2, 14, CAMPUS_MURO)
  const quinto = [[4 * PISO + 0.4, 13.9]] as const
  ventanal([57, 32], [10, 32], [0, 47], quinto, 1.9)
  ventanal([12, 1], [36, 1], [0, 24], quinto, 1.6)
  ventanal([9, 30], [9, 3], [0, 27], quinto, 2.4)
  ventanal([58, 3], [58, 30], [0, 27], quinto, 2.4)
  barandales(losa, 4 * PISO + 0.2)
  g.prisma(losa, 14, 5 * PISO, CAMPUS_MURO, CAMPUS_AZOTEA)
  for (const x of [26, 31]) g.caja(x, 14, 5 * PISO, x + 3.5, 18, 5 * PISO + 1.2, '#c9c8c4')

  // La torre de la escalera, de cristal bajo el volado del poniente: retícula blanca, el núcleo naranja y las rampas.
  g.caja(4, 17, 0, 12.5, 30, 11.2, '#a9c3c9')
  for (const [p, q, normal] of [
    [
      [4, 30],
      [4, 17],
      [-1, 0, 0],
    ],
    [
      [4, 17],
      [12.5, 17],
      [0, -1, 0],
    ],
    [
      [12.5, 30],
      [4, 30],
      [0, 1, 0],
    ],
  ] as const) {
    const l = largo(p, q)
    g.pano(p, q, [l * 0.3, l * 0.6], [0, 11.2], '#d98552', 0.03)
    const sobre = (s: number, z: number): [number, number, number] => [
      p[0] + ((q[0] - p[0]) * s) / l + normal[0] * 0.05,
      p[1] + ((q[1] - p[1]) * s) / l + normal[1] * 0.05,
      z,
    ]
    for (let k = 0; k < 4; k++) {
      const [s0, s1] = k % 2 === 0 ? [1, l - 1] : [l - 1, 1]
      const [z0, z1] = [k * 2.75, (k + 1) * 2.75]
      g.plano(
        [sobre(s0, z0), sobre(s1, z1), sobre(s1, z1 + 0.35), sobre(s0, z0 + 0.35)],
        normal,
        CAMPUS_MURO,
        0,
        [l, 0.35],
      )
    }
    const n = Math.round(l / 2.1)
    for (let k = 0; k <= n; k++) {
      const c = Math.min(l - 0.08, Math.max(0.08, (l * k) / n))
      g.pano(p, q, [c - 0.08, c + 0.08], [0, 11.2], CAMPUS_MURO, 0.08)
    }
    for (let z = 1.5; z < 11; z += 1.5)
      g.pano(p, q, [0, l], [z - 0.05, z + 0.05], CAMPUS_MURO, 0.09)
  }

  // La nave de dos pisos y su explanada, que sobresale de ella a lo largo.
  const nave: P2[] = [
    [66, 4.5],
    [110, 4.5],
    [118, 24.5],
    [66, 24.5],
  ]
  g.muros(nave, 0, PISO_EXPLANADA - 0.6, CAMPUS_MURO)
  const dos = [
    [0.3, 2.5],
    [3.3, 5.2],
  ] as const
  // Los lados largos y la punta sesgada, con pilastras entre los ventanales.
  for (let i = 0; i < 3; i++) {
    const [p, q] = [nave[i] as P2, nave[i + 1] as P2]
    const l = largo(p, q)
    ventanal(p, q, [0.4, l - 0.4], dos, 2.2)
    for (let c = 8.8; c < l - 4; c += 8.8)
      g.pano(p, q, [c - 0.35, c + 0.35], [0, PISO_EXPLANADA - 0.6], '#dfe6dc', 0.1)
  }
  g.prisma(
    [
      [66, 4],
      [111, 4],
      [119, 24],
      [66, 24],
    ],
    PISO - 0.4,
    PISO + 0.1,
    CAMPUS_MURO,
  )
  g.prisma(
    [
      [66, 3],
      [112, 3],
      [120, 25],
      [66, 25],
    ],
    PISO_EXPLANADA - 0.7,
    PISO_EXPLANADA,
    CAMPUS_MURO,
    CAMPUS_AZOTEA,
  )
  barandal([66, 3], [112, 3], PISO_EXPLANADA)
  barandal([120, 25], [66, 25], PISO_EXPLANADA)

  // La escalinata: sube del sur al norte pegada a la punta de la explanada, con descanso a la mitad, entre un pretil bajo y
  // el muro blanco inclinado del oriente.
  const borde = (y: number): number => 110.9 + 0.364 * y
  const ANCHO = 10
  const tramo = (y0: number, y1: number, alto: number): void => {
    g.prisma(
      [
        [borde(y0), y0],
        [borde(y0) + ANCHO, y0],
        [borde(y1) + ANCHO, y1],
        [borde(y1), y1],
      ],
      0,
      alto,
      CAMPUS_MURO,
      '#cfccc5',
    )
  }
  for (let k = 0; k < 6; k++) tramo(-3 + k * 1.6, -1.4 + k * 1.6, (k + 1) * 0.25)
  tramo(6.6, 9.6, 1.5)
  for (let k = 0; k < 9; k++) tramo(9.6 + k * 1.3, 10.9 + k * 1.3, 1.5 + (k + 1) * 0.5)
  tramo(21.3, 25, PISO_EXPLANADA)
  /** Una cara del muro del oriente, a `d` metros del borde de la escalinata, de `y = -3` a `y = 25`. */
  const cara = (d: number): [number, number, number][] => [
    [borde(-3) + d, -3, 0],
    [borde(25) + d, 25, 0],
    [borde(25) + d, 25, 7.4],
    [borde(-3) + d, -3, 1],
  ]
  g.plano(cara(ANCHO + 1.4), [0.93968, -0.34204, 0], CAMPUS_MURO, 0, [30, 4])
  g.plano(cara(ANCHO), [-0.93968, 0.34204, 0], CAMPUS_MURO, 0, [30, 4])
  g.plano(
    [
      [borde(-3) + ANCHO, -3, 1],
      [borde(-3) + ANCHO + 1.4, -3, 1],
      [borde(25) + ANCHO + 1.4, 25, 7.4],
      [borde(25) + ANCHO, 25, 7.4],
    ],
    [0, -0.22283, 0.97486],
    CAMPUS_MURO,
    0,
    [1.4, 29],
  )
  g.caja(borde(25), 25, 0, borde(25) + ANCHO + 1.4, 26, 7.4, CAMPUS_MURO)
  return g.fin(ANCHO_DE_ANAHUAC_ABI)
}

/**
 * El estacionamiento techado: planta baja abierta sobre columnas y, encima, la piel de paneles metálicos en tres grises
 * que esconde tres niveles. Arriba, el estacionamiento abierto con sus cajones, el hueco de la rampa y el cubo de la escalera.
 */
function modeloAnahuacEstacionamiento(): ModeloCasa {
  const g = new Malla()
  const { largo } = piezasDeCampus(g)
  const [ANCHO, FONDO] = [ANCHO_DE_ANAHUAC_ESTACIONAMIENTO, FONDO_DE_ANAHUAC_ESTACIONAMIENTO]
  const GRISES = ['#d0d3d6', '#b0b5bb', '#e8e9ea'] as const
  const OSCURO = '#565a61'
  const rectangulo = (d: number): (readonly [number, number])[] => [
    [d, d],
    [ANCHO - d, d],
    [ANCHO - d, FONDO - d],
    [d, FONDO - d],
  ]
  // Planta baja: el fondo en sombra, remetido, y las columnas al borde.
  g.muros(rectangulo(2), 0, 2.8, OSCURO)
  for (let x = 0.3; x < ANCHO; x += (ANCHO - 1.1) / 11)
    for (const y of [0.3, FONDO - 0.8])
      g.caja(x, y, 0, x + 0.5, y + 0.5, 2.8, CAMPUS_MURO, { detalle: true })
  for (const y of [11.5, 22]) {
    for (const x of [0.3, ANCHO - 0.8])
      g.caja(x, y, 0, x + 0.5, y + 0.5, 2.8, CAMPUS_MURO, { detalle: true })
  }
  // La piel: paneles verticales sobre un fondo oscuro, con la línea de cada entrepiso.
  g.muros(rectangulo(0.3), 2.8, 4 * PISO, OSCURO)
  const planta = rectangulo(0)
  for (const [i, p] of planta.entries()) {
    const q = planta[(i + 1) % 4] as readonly [number, number]
    const l = largo(p, q)
    const n = Math.round(l / 1.5)
    for (let k = 0; k < n; k++)
      g.pano(
        p,
        q,
        [(k * l) / n, ((k + 1) * l) / n - 0.18],
        [2.8, 4 * PISO + 1],
        GRISES[(k * 5 + i + (k >> 2)) % 3] as string,
        0,
      )
    for (const z of [2.9, 2 * PISO, 3 * PISO, 4 * PISO])
      g.pano(p, q, [0, l], [z - 0.08, z + 0.08], OSCURO, 0.03)
  }
  // La azotea es estacionamiento abierto: cajones pintados en las dos orillas y en las dos filas del medio, el hueco de la
  // rampa, los postes de luz y el cubo de la escalera.
  const AZOTEA = 4 * PISO
  g.prisma(rectangulo(0.35), AZOTEA - 0.3, AZOTEA, '#97948f')
  const raya = (x0: number, y0: number, x1: number, y1: number): void => {
    const z = AZOTEA + 0.04
    g.plano(
      [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ],
      [0, 0, 1],
      '#ecebe6',
      0,
      [x1 - x0, y1 - y0],
    )
  }
  for (const [y0, y1] of [
    [0.6, 5.6],
    [11.5, 16.5],
    [16.5, 21.5],
    [28.4, 33.4],
  ] as const)
    for (let x = 1; x < ANCHO; x += 2.6) {
      const enRampa = y0 > 6 && y0 < 25 && x > 34 && x < 50
      if (!enRampa && !(y0 < 6 && x < 11)) raya(x, y0, x + 0.15, y1)
    }
  raya(1, 16.4, 34, 16.6)
  raya(50, 16.4, ANCHO - 1, 16.6)
  g.caja(36, 10, AZOTEA, 49, 24, AZOTEA + 0.05, '#6c6f74')
  for (const x of [6, 33, 52, 80])
    g.caja(x - 0.15, 16.35, AZOTEA, x + 0.15, 16.65, AZOTEA + 3.6, '#6f737a', { detalle: true })
  g.caja(3, 3, AZOTEA, 10, 9, AZOTEA + 3.2, CAMPUS_MURO)
  return g.fin(ANCHO)
}

/**
 * El polideportivo: las gradas hacia la pista, dos plantas bajas y encima el gimnasio de doble altura, con sus dos cajas
 * de vidrio de marco naranja, la nave gris, la torre blanca del oriente y el costado oriente volado con sus escaleras.
 * El desnivel del terreno no se representa, y no lleva letras ni escudos.
 */
function modeloAnahuacPolideportivo(): ModeloCasa {
  const g = new Malla()
  const { paneles } = piezasDeCampus(g)
  const [MURO, AZOTEA, VIDRIO] = [CAMPUS_MURO, CAMPUS_AZOTEA, CAMPUS_VIDRIO]
  const NARANJA = '#e8762c'
  const NAVE = '#b4b8bc'
  type P2 = readonly [number, number]
  /** Un vidrio con sus junquillos blancos cada `paso` metros, a lo largo del muro `p`-`q`. */
  const vidrio = (p: P2, q: P2, z: P2, paso: number): void => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    g.pano(p, q, [0, l], z, VIDRIO, 0.06, Material.vidrio)
    for (let c = paso; c < l - 0.5; c += paso) g.pano(p, q, [c - 0.07, c + 0.07], z, MURO, 0.09)
  }
  const cuerpo = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z0: number,
    z1: number,
    color = MURO,
  ): void => {
    g.caja(x0, y0, z0, x1, y1, z1, color)
    g.caja(x0 + 0.4, y0 + 0.4, z1, x1 - 0.4, y1 - 0.4, z1 + 0.05, AZOTEA)
  }

  // Las gradas: blancas a los lados y naranjas al centro, cuatro filas.
  for (const [x0, x1, color] of [
    [11, 31, MURO],
    [35, 57, NARANJA],
    [61, 89, MURO],
  ] as const)
    for (let k = 0; k < 4; k++) g.caja(x0, 0.6 + k * 1.6, k * 0.75, x1, 7, (k + 1) * 0.75, color)

  // Las dos cajas del gimnasio: el volumen naranja, su marco volado y el vidrio de dos niveles.
  for (const [x0, x1] of [
    [10, 32],
    [59, 90],
  ] as const) {
    g.caja(x0, 7, 0, x1, 20, 5, MURO)
    cuerpo(x0, 7, x1, 20, 5, 16.8, NARANJA)
    for (const [a, b, z0, z1] of [
      [x0, x1, 5, 6.2],
      [x0, x1, 15.8, 17],
      [x0, x0 + 1.4, 6.2, 15.8],
      [x1 - 1.4, x1, 6.2, 15.8],
    ] as const)
      g.caja(a, 5.5, z0, b, 7, z1, NARANJA)
    vidrio([x0 + 1.4, 6.6], [x1 - 1.4, 6.6], [6.2, 15.8], 3.2)
    g.pano([x0 + 1.4, 6.6], [x1 - 1.4, 6.6], [0, x1 - x0 - 2.8], [10.85, 11.15], MURO, 0.12)
    vidrio([x0 + 1, 7], [x1 - 1, 7], [3.3, 4.8], 4)
  }
  // El cuerpo blanco del centro, con su vidrio, el balcón y las ventanas bajas.
  cuerpo(32, 7, 59, 20, 0, 15)
  vidrio([35, 7], [56, 7], [7, 14], 3.5)
  g.pano([35, 7], [56, 7], [0, 21], [10.4, 10.6], MURO, 0.12)
  for (const x of [32.3, 57.3]) g.pano([x, 7], [x + 1.4, 7], [0, 1.4], [6, 14.6], VIDRIO, 0.06)
  vidrio([35, 7], [56, 7], [3.3, 4.8], 4)
  g.caja(32, 5, 5.6, 59, 7, 6.1, MURO)
  g.pano([32, 5], [59, 5], [0, 27], [6.1, 7.1], '#8fa3b0', 0.02, Material.vidrio)
  // La punta poniente, blanca con su paño de vidrio, y el fondo de ese lado.
  cuerpo(90, 7, 102, 34, 0, 17)
  vidrio([92, 7], [101, 7], [6, 16], 3)
  cuerpo(48, 20, 90, 34, 0, 14)
  for (const z of [2, 8.5]) {
    vidrio([102, 10], [102, 31], [z, z + 1.6], 3.5)
    vidrio([99, 34], [51, 34], [z, z + 1.6], 4)
    vidrio([45, 62], [7, 62], [z, z + 1.6], 4)
  }
  paneles([-1, 0], [0, 1], [[60, 8, 89, 19]], 16.85)
  paneles([-1, 0], [0, 1], [[60, 21, 89, 33]], 14.05)

  // El gimnasio: el cuerpo de doce metros y encima la nave gris con sus dos cumbreras.
  g.muros(
    [
      [4, 12],
      [48, 12],
      [48, 62],
      [4, 62],
    ],
    0,
    12,
    MURO,
  )
  g.caja(4, 12, 11.95, 48, 62, 12, AZOTEA)
  g.caja(4, 20, 12, 47, 61, 18, NAVE)
  g.caja(4.4, 20.4, 18, 46.6, 60.6, 18.05, '#d3d4d1')
  for (const y of [33, 47]) g.caja(6, y, 18, 45, y + 0.6, 18.4, '#8d9196', { detalle: true })
  vidrio([10, 19], [10, 13], [12.6, 16], 2)

  // La torre blanca de la punta oriente, junto a la pista.
  cuerpo(0, 3, 10, 12, 0, 13)
  vidrio([1, 3], [9, 3], [8.5, 10.2], 2)
  vidrio([0, 11], [0, 4], [8.5, 10.2], 1.8)
  g.pano([1, 3], [9, 3], [5, 7], [6, 6.8], VIDRIO, 0.06, Material.vidrio)

  // El costado oriente: el volado de arriba con su franja de ventanas, el plafón inclinado y la pared remetida.
  cuerpo(0, 12, 4, 58, 10.5, 12)
  vidrio([0, 57], [0, 13], [10.8, 11.6], 4)
  g.plano(
    [
      [0, 12, 10.5],
      [0, 58, 10.5],
      [4, 58, 6],
      [4, 12, 6],
    ],
    [-0.7474, 0, -0.6644],
    '#c2c3c1',
    0,
    [46, 6],
  )
  g.caja(0, 58, 0, 4, 62, 12, MURO)
  // La banda naranja de la planta baja, que baja hacia las puertas del centro.
  for (const [y0, y1, z0, z1] of [
    [12, 34, 4.8, 1.6],
    [43, 58, 1.6, 4.8],
  ] as const)
    g.plano(
      [
        [3.96, y0, 0],
        [3.96, y1, 0],
        [3.96, y1, z1],
        [3.96, y0, z0],
      ],
      [-1, 0, 0],
      NARANJA,
      0,
      [y1 - y0, 4.8],
    )
  g.pano([4, 42], [4, 35], [0, 7], [0, 3], VIDRIO, 0.08, Material.vidrio)
  // Las dos escaleras: suben hacia las puntas hasta un descanso con su puerta.
  for (const [arranque, sentido] of [
    [46, 1],
    [29, -1],
  ] as const) {
    for (let s = 0; s < 8; s++) {
      const y = arranque + sentido * s
      g.caja(1, Math.min(y, y + sentido), 0, 3.6, Math.max(y, y + sentido), (s + 1) * 0.45, MURO, {
        detalle: true,
      })
    }
    const [a, b] = [arranque + sentido * 8, arranque + sentido * 12]
    g.caja(1, Math.min(a, b), 3.35, 4, Math.max(a, b), 3.6, MURO)
    const c = (a + b) / 2
    g.pano([4, c + 1.2], [4, c - 1.2], [0, 2.4], [3.6, 5.9], VIDRIO, 0.09, Material.vidrio)
  }
  for (const y of [14, 32, 38.5, 45, 61]) g.caja(0.2, y, 0, 0.5, y + 0.3, 10.5, MURO)
  return g.fin(ANCHO_DE_ANAHUAC_POLIDEPORTIVO)
}

/** Los baños de las canchas: un piso blanco con su franja naranja y el techo volado. */
function modeloAnahuacBanos(): ModeloCasa {
  const g = new Malla()
  const { largo, franja } = piezasDeCampus(g)
  const planta = PLANTA_ANAHUAC_BANOS
  g.muros(planta, 0, PISO, CAMPUS_MURO)
  for (const [i, p] of planta.entries()) {
    const q = planta[(i + 1) % 4] as readonly [number, number]
    franja(p, q, [1.9, 2.5], '#e8762c')
    for (let c = 2; c < largo(p, q) - 1; c += 3.2)
      g.pano(p, q, [c, c + 1.2], [1.1, 1.8], CAMPUS_VIDRIO, 0.05, Material.vidrio)
  }
  for (const x of [5.5, 10]) g.pano([0, 0], [16.7, 0], [x, x + 1.1], [0, 1.85], CAMPUS_VIDRIO, 0.08)
  g.caja(-0.5, -0.8, PISO, 17.2, 11.8, PISO + 0.3, CAMPUS_AZOTEA)
  return g.fin(ANCHO_DE_ANAHUAC_BANOS)
}

const NANDU_MURO = '#e3ddd0'

/**
 * Una bahía de Distrito Nandú (mira a -y, a la calle). `galeria` es la de la mitad poniente, con el corredor alto y su
 * barandal; la otra es la cerrada, con la celosía negra de piso a techo. `portal` suma la escalera, la columna de
 * concreto y la marquesina de la entrada. Por detrás, al parque, puertas, celosía de block y una ventana alta. Sin
 * letras.
 */
function modeloNandu(galeria: boolean, portal = false): ModeloCasa {
  const g = new Malla()
  const A = portal ? ANCHO_DE_PORTAL_NANDU : ANCHO_DE_NANDU
  const F = FONDO_DE_NANDU
  const H = 8.2
  const LOSA = '#d3cdbf'
  const PUERTA = '#6e5036'
  const CRISTAL = '#3b4147'
  const NEGRO = '#232427'
  const azotea = { azotea: true, colorAzotea: '#d6d5cf' } as const
  const fondo = galeria ? 2 : 1.5
  g.caja(0, fondo, 0, A, F, H, NANDU_MURO, azotea)
  g.caja(0, 0, galeria ? 6.5 : PISO, A, fondo, H, NANDU_MURO, azotea)
  g.frente(0.5, A - 0.5, 0, 2.6, fondo, PUERTA, Material.vidrio)
  g.caja(0, 0, 0, 0.35, 0.35, PISO, NANDU_MURO)
  if (galeria) {
    g.caja(0, 0, PISO - 0.1, A, 2, PISO + 0.2, LOSA)
    g.frente(0.6, A / 2 - 0.3, 3.2, 5.7, 2, CRISTAL, Material.vidrio)
    g.frente(A / 2 + 0.3, A - 0.6, 3.2, 5.7, 2, CRISTAL, Material.vidrio)
    g.frente(0, A, 4.15, 4.3, 0.05, NEGRO)
    for (let x = 0.1; x < A; x += A / 6) g.frente(x, x + 0.08, PISO + 0.2, 4.15, 0.05, NEGRO)
  } else {
    g.caja(A * 0.32, -0.35, 3.5, A * 0.68, 0, 7.6, NEGRO, { detalle: true })
    g.frente(A * 0.6, A * 0.66, 3.7, 7.4, -0.36, '#c99a55')
    for (let z = 4.3; z < 7.4; z += 0.75)
      g.frente(A * 0.34, A * 0.58, z, z + 0.12, -0.36, '#4b4c51')
  }
  g.atras(0.5, A / 2 - 0.3, 0, 2.5, F, PUERTA, Material.vidrio)
  g.atras(A / 2 + 0.3, A - 0.5, 0, 2.5, F, PUERTA, Material.vidrio)
  g.caja(0, F, 2.7, A, F + 0.5, PISO + 0.05, LOSA)
  g.caja(0, F, 3.2, A, F + 0.2, 5.4, '#a3a29c', { material: Material.piedra })
  g.atras(A * 0.42, A * 0.56, 5.6, 7.8, F, CRISTAL, Material.vidrio)
  if (portal) {
    g.caja(A * 0.42, -3, 0, A * 0.56, -1.4, 9.3, '#a7a6a1')
    for (let k = 0; k < 6; k++)
      g.caja(
        A * 0.58 + k * 0.5,
        -1.4,
        0,
        A * 0.58 + (k + 1) * 0.5,
        -0.1,
        ((6 - k) * PISO) / 6,
        LOSA,
        {
          detalle: true,
        },
      )
    g.caja(0.3, -4.5, 9.3, A - 0.3, 4, 9.9, NANDU_MURO)
    g.frente(0.3, A - 0.3, 9.3, 9.55, -4.5, '#8c6445')
  }
  return g.fin(A)
}

/** El muro de block que remata cada extremo de Distrito Nandú. */
function modeloMuroNandu(): ModeloCasa {
  const g = new Malla()
  g.caja(0, 0, 0, ANCHO_DE_MURO_NANDU, FONDO_DE_NANDU, 8.4, '#cfc6b4', {
    material: Material.piedra,
  })
  // La albardilla que corona el muro.
  g.caja(0, 0, 8.4, ANCHO_DE_MURO_NANDU, FONDO_DE_NANDU, 8.55, NANDU_MURO, { detalle: true })
  return g.fin(ANCHO_DE_MURO_NANDU)
}

const GOLF_TEJA = '#a9522f'
const GOLF_OCRE = '#c9972f'
const GOLF_PIEDRA = '#4f4c49'

/**
 * Salón del restaurante de la casa club de golf (mira a -y, hacia la plaza de entrada): muro blanco bajo un tejado de
 * teja a cuatro aguas con cumbrera y chimenea blanca. Por la cara de atrás, hacia el campo, el nivel de abajo es de piedra
 * volcánica con cortinas metálicas y arriba corre una terraza de madera con barandal y ventanales. Sin letreros.
 */
function modeloSalonGolf(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_GOLF_SALON, FONDO_DE_GOLF_SALON]
  g.caja(0, 0, 0, A, F, 6.3, '#f3f1ec')
  g.caja(0, F, 0, A, F + 0.1, 3.1, GOLF_PIEDRA, { material: Material.piedra })
  for (let i = 0; i < 4; i++)
    g.atras(2.2 + i * 6, 6.4 + i * 6, 0, 2.7, F + 0.1, '#f1f1ee', Material.persiana)
  g.caja(0, F + 0.1, 3.1, A, F + 2.4, 3.25, '#5b3a29', { material: Material.madera, detalle: true })
  g.caja(0, F + 2.2, 3.25, A, F + 2.4, 4.3, '#4a2f22', {
    material: Material.barandal,
    detalle: true,
  })
  g.atras(1.5, A - 1.5, 3.6, 5.9, F + 0.1, VIDRIO, Material.vidrio)
  for (let i = 0; i < 5; i++)
    g.frente(1.5 + i * 5, 4.3 + i * 5, 1.0, 3.0, 0, VIDRIO, Material.vidrio)
  g.techoLargo(-1, -1, A + 1, F + 1, 6.3, 8.6, GOLF_TEJA)
  g.caja(7.8, F - 3.4, 6.3, 9.4, F - 1.8, 10, '#f6f4ef')
  return g.fin(A, [0, 3.1, 6.3])
}

/**
 * Casa club de golf, el ala de la entrada (mira a -y, hacia el círculo de adoquín): muros blancos con zócalo y remate ocre,
 * un pórtico bajo tejado de teja sobre el acceso, huecos oscuros de los arcos y cactos de barril al pie. Sin letreros.
 */
function modeloClubGolf(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_GOLF_CLUB, FONDO_DE_GOLF_CLUB]
  g.caja(0, 0, 0, A, F, 4.4, '#f3f1ec', {
    azotea: true,
    colorAzotea: '#d9d4c8',
    borde: true,
    colorBorde: GOLF_OCRE,
  })
  g.caja(5.5, -1.4, 0, 12.5, 0, 3.6, '#f3f1ec')
  g.techoLargo(4.7, -2.4, 13.3, 3, 3.6, 5.3, GOLF_TEJA)
  g.frente(0, A, 0, 0.7, -0.02, GOLF_OCRE)
  for (const x of [1.4, 3.3, 13.6, 15.5]) g.frente(x, x + 1.4, 0.7, 3.2, -0.02, '#2b2a2c')
  g.frente(7.2, 10.8, 0.4, 3.0, -1.42, '#3b2a20', Material.madera)
  for (const x of [1.4, 16.2]) g.planta(x, -0.9, 'biznaga', 0.4)
  for (const x of [6.4, 11.6]) g.planta(x, -1.9, 'biznaga', 0.4)
  return g.fin(A)
}

/**
 * Almacén de los carritos de golf (mira a -y, hacia el estacionamiento): una nave de muros blancos bajo una cubierta metálica gris
 * de poca pendiente y aleros largos, con un hueco abierto en un extremo y portones al frente. Sin letreros.
 */
function modeloAlmacenGolf(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_GOLF_ALMACEN, FONDO_DE_GOLF_ALMACEN]
  g.caja(0, 0, 0, A, F, 5.2, '#eceae4')
  g.techoLargo(-0.8, -1, A + 0.8, F + 1, 5.2, 6.9, '#b4b8b8', true)
  g.frente(A - 5.6, A - 1.2, 0, 4.2, 0, '#2b2b2e')
  for (const x of [2, 7]) g.frente(x, x + 4, 0.4, 3.4, 0, '#d9d7d0')
  return g.fin(A)
}

/**
 * Bahía de Plaza Luna (mira a -y, al estacionamiento): dos plantas de locales metidas dos metros, con el balcón corrido
 * de barandal oscuro arriba, columnas claras, paños de madera sobre el cristal y la losa de remate. La de la `escalera`
 * lleva delante el marco de piedra oscura con sus peldaños y el techo volado; la de la `punta`, la pérgola. Sale de las
 * fotos del propietario, sin letreros.
 */
function modeloLuna(punta = false, escalera = false): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_LUNA
  const F = FONDO_DE_LUNA
  const LOSA = '#b9bab5'
  const COLUMNA = '#f6f4ee'
  const MADERA = '#8c6445'
  const PIEDRA = '#585a60'
  const OSCURO = '#232428'
  const CRISTAL = '#4a5966'
  const H = 2 * PISO
  g.caja(0, 2, 0, A, F, H, '#c9c7c0')
  for (const x of punta ? [0, A - 0.6] : [0]) g.caja(x, -0.1, 0, x + 0.6, 0.6, H, COLUMNA)
  for (const z of [0, PISO]) {
    g.frente(0.6, A - 0.15, z + 0.1, z + 2.1, 2, CRISTAL, Material.vidrio)
    g.frente(0.6, A - 0.15, z + 2.15, z + 2.75, 1.98, MADERA)
    g.atras(1.4, A - 1.4, z + 1, z + 2.3, F, CRISTAL, Material.vidrio)
  }
  g.caja(0, 0, PISO - 0.25, A, 2, PISO + 0.05, LOSA)
  g.frente(0, A, PISO + 0.9, PISO + 1.05, 0.06, OSCURO)
  g.frente(A / 2 - 0.04, A / 2 + 0.04, PISO + 0.05, PISO + 0.9, 0.06, OSCURO)
  g.caja(0, -0.4, H, A, F + 0.2, H + 0.8, LOSA)
  // La cubierta va aparte: con sombra de azotea cada bahía marcaría una junta.
  g.caja(0, 0, H + 0.8, A, F - 0.2, H + 0.86, '#c4c2bc')
  if (punta)
    for (let k = 0; k < 5; k++)
      g.caja(A - 1.6 + k * 0.5, -1.6, H + 0.1, A - 1.4 + k * 0.5, 0, H + 0.25, OSCURO, {
        detalle: true,
      })
  if (escalera) {
    for (const x of [0.2, A - 1])
      g.caja(x, -3.2, 0, x + 0.8, -2.4, H + 0.6, PIEDRA, { material: Material.piedra })
    g.caja(1, -3.2, H, A - 1, -2.4, H + 0.6, PIEDRA, { material: Material.piedra })
    for (let k = 0; k < 6; k++)
      g.caja(1.1 + k * 0.4, -2.2, 0, 1.5 + k * 0.4, -0.9, ((k + 1) * PISO) / 6, OSCURO, {
        detalle: true,
      })
    g.caja(3.5, -2.4, PISO - 0.2, A - 1, 0, PISO, OSCURO)
    for (const x of [0.5, A - 0.7])
      g.caja(x, -2.9, H + 0.6, x + 0.2, -2.7, H + 2.6, OSCURO, { detalle: true })
    g.caja(-0.9, -4.5, H + 2.6, A + 0.9, 3, H + 3.5, '#3c3b3d', {
      azotea: true,
      colorAzotea: '#8d8e8c',
    })
  }
  return g.fin(A)
}

/**
 * Los sanitarios del Parque Jamadí (fotos del propietario): muros de piedra blanca, pórtico de madera en la cabecera
 * sur (x = 0), techo verde a dos aguas y chimenea de ladrillo en la otra cabecera.
 */
function modeloSanitariosJamadi(): ModeloCasa {
  const g = new Malla()
  const [A, F, H] = [ANCHO_DE_SANITARIOS_JAMADI, FONDO_DE_SANITARIOS_JAMADI, 3]
  const MADERA = '#6b4a36'
  g.caja(1.8, 0.4, 0, A - 0.3, F - 0.4, H, '#e6e2d6')
  for (const y of [0.4, F / 2 - 0.15, F - 0.7]) g.caja(0.2, y, 0, 0.5, y + 0.3, H, MADERA)
  g.caja(0.1, 0.3, H - 0.25, A - 0.2, F - 0.3, H, MADERA)
  g.techoLargo(-0.3, -0.3, A + 0.3, F + 0.3, H, 4.7, '#2f5a46', true)
  g.caja(A - 2.2, 3, H, A - 0.8, F - 3, 5.5, '#7a4a32')
  for (const x of [3.2, 6.4, 9.6]) g.frente(x, x + 1, 0, 2.2, 0.4, '#4b3a30')
  for (const x of [3.5, 7.5, 11.5]) g.atras(x, x + 1.4, 1.6, 2.4, F - 0.4, VIDRIO, Material.vidrio)
  return g.fin(A)
}

/**
 * El muro de escalada del Jamadí (fotos del propietario): una pared crema, alta en un extremo (x = 0) y que baja en cola,
 * con presas y una ventana redonda, y al frente una plataforma redonda de piedra con barandal.
 */
function modeloEscaladaJamadi(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_ESCALADA_JAMADI
  const [Y0, Y1, TALUD] = [4.2, 6.6, 0.5]
  const SILUETA = [
    [0.3, 2.4],
    [1.2, 3.8],
    [2.3, 4.2],
    [3.4, 3.8],
    [4.6, 2.8],
    [6.2, 1.9],
    [8.2, 1.2],
    [10.2, 0.8],
    [12, 0.5],
  ] as const
  const alto = (x: number): number => {
    const i = SILUETA.findIndex(([px]) => px >= x)
    const [x1, h1] = SILUETA[Math.max(i, 1)] as readonly [number, number]
    const [x0, h0] = SILUETA[Math.max(i, 1) - 1] as readonly [number, number]
    return h0 + ((h1 - h0) * (x - x0)) / (x1 - x0)
  }
  g.caja(0, Y0 - 0.2, 0, 12.4, Y1 + 0.2, 0.3, '#7c6a58')
  g.perfil(SILUETA, Y0, Y1, TALUD, '#f7f0d4')
  // Presas repartidas sin azar sobre la cara del frente.
  for (let i = 0; i < 26; i++) {
    const x = 0.7 + ((i * 0.618) % 1) * 9
    const z = 0.45 + ((i * 0.414) % 1) * (alto(x) - 0.7)
    const y = Y0 + (TALUD * z) / alto(x) - 0.06
    const color = ['#8a3b2e', '#4a4a52', '#7a6248'][i % 3] as string
    g.caja(x - 0.09, y - 0.06, z - 0.09, x + 0.09, y + 0.06, z + 0.09, color, { detalle: true })
  }
  const yOjo = Y0 + (TALUD * 2.4) / alto(2.4) - 0.1
  const ojo = Array.from(
    { length: 8 },
    (_, i): V3 => [
      2.4 + 0.7 * Math.cos((Math.PI * i) / 4),
      yOjo,
      2.4 + 0.7 * Math.sin((Math.PI * i) / 4),
    ],
  )
  for (const q of [
    [0, 1, 2, 3],
    [0, 3, 4, 7],
    [7, 4, 5, 6],
  ])
    g.plano(
      q.map((i) => ojo[i] as V3),
      [0, -1, 0],
      '#4a453c',
      0,
      [1.4, 1.4],
    )
  // La plataforma, su piso oscuro, el barandal y los escalones que bajan hacia la cola.
  const aro = (r: number): [number, number][] =>
    Array.from({ length: 14 }, (_, i) => [
      7 + r * Math.cos((Math.PI * i) / 7),
      2.5 + r * Math.sin((Math.PI * i) / 7),
    ])
  g.prisma(aro(2.3), 0, 1.4, '#8a6f62')
  g.prisma(aro(1.95), 1.4, 1.43, '#4a423c')
  const barandal = aro(2.1)
  for (let i = 5; i <= 14; i++) {
    const [x, y] = barandal[i % 14] as [number, number]
    g.caja(x - 0.05, y - 0.05, 1.4, x + 0.05, y + 0.05, 2.4, '#33302c', { detalle: true })
    if (i === 14) continue
    const [u, v] = barandal[(i + 1) % 14] as [number, number]
    g.prisma(
      [
        [x, y - 0.04],
        [u, v - 0.04],
        [u, v + 0.04],
        [x, y + 0.04],
      ],
      2.32,
      2.4,
      '#33302c',
    )
  }
  for (const [i, z] of [1.05, 0.7, 0.35].entries())
    g.caja(9.2 + i * 0.55, 1.8, 0, 9.75 + i * 0.55, 3.2, z, '#b3ada4')
  return g.fin(A)
}

/** Una de las torres de piedra del acceso del Jamadí: mampostería oscura con el remate en pendiente. */
function modeloTorreJamadi(): ModeloCasa {
  const g = new Malla()
  const [A, F] = [ANCHO_DE_TORRE_JAMADI, FONDO_DE_TORRE_JAMADI]
  const piedra = { material: Material.piedra }
  g.caja(0, 0, 0, A, F, 2.5, '#8f7d62', piedra)
  for (let i = 0; i < 5; i++)
    g.caja((i * A) / 5, 0, 2.5, ((i + 1) * A) / 5, F, 2.6 + i * 0.11, '#8f7d62', {
      ...piedra,
      detalle: true,
    })
  return g.fin(A)
}

/**
 * Discovery Center (mira a -y, hacia la avenida): la planta alta blanca vuela sobre una planta baja remetida, de vidrio
 * corrido con parteluces entre muros de piedra; en la alta, una cinta de vidrio con parteluces, aletas blancas en el
 * tramo de poniente y una franja ciega arriba; la azotea es salmón con pretil blanco, pasto y una terraza de losas. Sale de las fotos de
 * la obra y de la ficha, sin letras ni rótulos.
 */
function modeloDiscovery(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_DISCOVERY
  const F = FONDO_DE_DISCOVERY
  const BLANCO = '#f4f3ef'
  const PIEDRA = '#77726a'
  const MARCO = '#2b2d2f'
  const CRISTAL = '#33424f'
  const TERRACOTA = '#b5614a'
  const SALMON = '#c9796a'
  const REMETE = 3.6
  const T = PISO
  // Planta baja: zócalo de piedra clara y vidrio corrido al fondo del pórtico, con parteluces cada 3 m.
  g.caja(2.5, REMETE, 0, A - 2.5, F - 1.5, T, PIEDRA, { material: Material.piedra })
  g.frente(3.4, A - 3.4, 0.2, T - 0.25, REMETE, CRISTAL, Material.vidrio)
  for (let x = 3.4; x <= A - 3.3; x += 3)
    g.caja(x - 0.07, REMETE - 0.12, 0.15, x + 0.07, REMETE, T - 0.2, MARCO, { detalle: true })
  g.caja(3.3, REMETE - 0.12, T - 0.32, A - 3.3, REMETE, T - 0.2, MARCO, { detalle: true })
  // Los pilares del pórtico y el canto de la losa.
  for (const x of [1.4, A / 3, (2 * A) / 3, A - 1.4])
    g.caja(x - 0.25, 0.9, 0, x + 0.25, 1.4, T, BLANCO, { detalle: true })
  // Planta alta, con la azotea salmón de la foto aérea y un pretil blanco grueso alrededor.
  g.caja(0, 0, T, A, F, 2 * T, BLANCO, {
    azotea: true,
    colorAzotea: SALMON,
    borde: true,
    colorBorde: BLANCO,
  })
  for (const [x0, y0, x1, y1] of [
    [0, 0, A, 0.45],
    [0, F - 0.45, A, F],
    [0, 0.45, 0.45, F - 0.45],
    [A - 0.45, 0.45, A, F - 0.45],
  ] as const)
    g.caja(x0, y0, 2 * T, x1, y1, 2 * T + 0.65, BLANCO)
  g.caja(-0.1, -0.1, T - 0.35, A + 0.1, F + 0.1, T, '#d9d8d3', { detalle: true })
  // La cinta de vidrio de la planta alta, al frente y atrás, con parteluces cada 3,5 m y la franja ciega arriba.
  for (const [lado, y] of [
    ['frente', 0],
    ['atras', F],
  ] as const) {
    g[lado](1.4, A - 1.4, T + 0.6, T + 2.2, y, CRISTAL, Material.vidrio)
    for (let x = 1.4; x <= A - 1.3; x += 3.5) {
      const d = lado === 'frente' ? -0.1 : 0
      g.caja(x - 0.06, y + d, T + 0.5, x + 0.06, y + d + 0.1, T + 2.3, MARCO, { detalle: true })
    }
  }
  for (const [x, lado] of [
    [0, -1],
    [A, 1],
  ] as const)
    g.costado(5, F - 5, T + 0.8, T + 2.2, x, lado, CRISTAL, Material.vidrio)
  // Las aletas blancas verticales del tramo de poniente (el de x grande).
  for (let k = 0; k < 8; k++) {
    const x = A - 16 + k * 1.6
    g.caja(x, -0.4, T + 0.1, x + 0.14, 0, 2 * T - 0.1, BLANCO, { detalle: true })
  }
  // La azotea, como en la aérea: salmón al frente, pasto atrás, a la derecha y a la izquierda, con una terraza de losas
  // sobre el pasto del fondo, el volumen blanco de la escalera con techo salmón y unos bastidores grises al borde.
  const Z = 2 * T + 0.03
  g.suelo(1, 9, 14.5, F - 1, Z, '#78a84a', Material.pasto)
  g.suelo(14.5, 16.5, A - 1, F - 1, Z, '#78a84a', Material.pasto)
  g.suelo(A - 9, 1, A - 1, 16.5, Z, '#78a84a', Material.pasto)
  g.suelo(2.5, 13, 9.5, 19, Z + 0.02, '#b8a48a', Material.adoquin)
  g.caja(19, 8, 2 * T, 26.5, 15, 2 * T + 3, BLANCO, {
    azotea: true,
    colorAzotea: SALMON,
    borde: true,
    colorBorde: BLANCO,
  })
  g.caja(19.5, 7.9, 2 * T + 0.6, 26, 8, 2 * T + 2.4, CRISTAL, { detalle: true })
  // Los bastidores grises de lucernarios y paneles, al borde del frente.
  for (const [x0, x1] of [
    [2, 8],
    [9.5, 15],
  ] as const) {
    g.caja(x0, 2, 2 * T, x1, 4.4, 2 * T + 0.35, '#6b6f72', { detalle: true })
    g.suelo(x0 + 0.3, 2.3, x1 - 0.3, 4.1, 2 * T + 0.37, '#2f3b45', Material.vidrio)
  }
  g.caja(18, 4.5, 2 * T, 28, 5.7, 2 * T + 0.3, '#8e9194', { detalle: true })
  // El balcón volado del costado de poniente: la huella de 22 m² con techo rojo que se ve en la aérea.
  g.caja(A, 1, T + 0.3, A + 4.3, 6.6, 2 * T - 0.5, BLANCO, {
    azotea: true,
    colorAzotea: TERRACOTA,
    borde: true,
    colorBorde: BLANCO,
  })
  g.costado(1.3, 6.3, T + 0.6, 2 * T - 0.8, A + 4.3, 1, CRISTAL, Material.vidrio)
  // La torre esbelta de piedra gris, con la ranura iluminada, y la trabe que llega a ella.
  g.caja(-2.2, -3.4, 0, -0.8, -2, 22, '#b3b6b0', { material: Material.piedra })
  g.frente(-1.85, -1.15, 17.5, 21, -3.4, '#f2d77a')
  g.caja(-2.3, -3.5, 21.6, -0.7, -1.9, 22.1, '#8c8f89', { detalle: true })
  g.caja(-2.2, -3.4, T + 2.2, 12, -2, T + 2.6, '#cfd0cb', { detalle: true })
  g.caja(11.8, -3.2, 0, 12.3, -2.2, T + 2.2, '#cfd0cb', { detalle: true })
  for (const [x, y] of [
    [5, 11],
    [12.5, 21],
    [35, 6],
    [36.5, 13],
  ] as const)
    g.planta(x, y, 'dalea', 0.9, 2 * T)
  return g.fin(A)
}

/**
 * Contenedor de oficinas de un piso (mira a -y), como los que rodean el Discovery Center en sus fotos: estructura de
 * acero oscuro con paneles blancos, un paño de madera y un paño de vidrio con parteluces, y el techo con volado.
 * Sirve a casi todas las huellas chicas de su zona, escalado a lo ancho y a lo hondo; la altura y el reparto de los
 * paños son estimados, porque ni los datos abiertos ni las fichas traen más.
 */
function modeloOficina(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_OFICINA
  const F = FONDO_DE_OFICINA
  const H = 3.3
  const MARCO = '#2b2d2f'
  g.caja(0, 0, 0.3, A, F, H, '#dcdad3')
  g.caja(-0.05, -0.05, 0, A + 0.05, F + 0.05, 0.3, '#4a4c4d', { detalle: true })
  g.caja(-0.35, -0.35, H, A + 0.35, F + 0.35, H + 0.25, MARCO, {
    azotea: true,
    colorAzotea: '#8c8a85',
  })
  for (const x of [0, A - 0.25])
    for (const y of [0, F - 0.25])
      g.caja(x, y, 0.3, x + 0.25, y + 0.25, H, MARCO, { detalle: true })
  // El frente: paño de vidrio con parteluces, paño blanco y paño de madera.
  g.frente(0.4, 6.4, 0.6, 3.0, 0, CRISTAL_GRIS, Material.vidrio)
  for (const x of [0.4, 2.4, 4.4, 6.4])
    g.caja(x - 0.06, -0.12, 0.5, x + 0.06, 0, 3.1, MARCO, { detalle: true })
  g.caja(6.6, -0.06, 0.5, 8.6, 0.04, 3.1, '#f2f0eb', { detalle: true })
  g.caja(8.8, -0.1, 0.5, A - 0.4, 0.04, 3.1, '#a9723f', {
    material: Material.madera,
    detalle: true,
  })
  // Atrás y a los lados: panel liso con una ventana.
  g.atras(2, A - 2, 1.0, 2.5, F, CRISTAL_GRIS, Material.vidrio)
  g.costado(3, F - 3, 1.0, 2.5, 0, -1, CRISTAL_GRIS, Material.vidrio)
  g.costado(3, F - 3, 1.0, 2.5, A, 1, CRISTAL_GRIS, Material.vidrio)
  return g.fin(A)
}

/**
 * Contenedor de oficinas de dos pisos (mira a -y), como el módulo de ventas de la foto del propietario: la planta baja
 * toda de tablones de madera y la alta un volumen de acero oscuro con vidrio y barandal de varillas. En la foto un cartel
 * tapa parte del frente alto: aquí no va, y el vidrio con sus parteluces sigue de lado a lado. Estimado: no se sabe
 * cuáles huellas de la zona son de dos pisos.
 */
function modeloContenedorDoble(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_OFICINA
  const F = FONDO_DE_OFICINA
  const H = 3.3
  const MARCO = '#2b2d2f'
  // Dentro de su huella: ni el techo ni el zócalo la pasan, para que dos módulos vecinos no se monten.
  // La planta baja, toda de tablones de madera horizontales, sobre un zócalo oscuro.
  g.caja(0, 0, 0, A, F, 0.25, '#4a4c4d', { detalle: true })
  g.caja(0.05, 0.05, 0.25, A - 0.05, F - 0.05, H, '#a9723f', { material: Material.madera })
  // La alta, un volumen de acero oscuro: vidrio con varillas de barandal a un lado y el resto, un panel liso.
  g.caja(0, 0, H, A, F, 2 * H, MARCO, { azotea: true, colorAzotea: '#8c8a85' })
  g.frente(0.5, A - 0.5, H + 0.5, 2 * H - 0.35, 0, CRISTAL_GRIS, Material.vidrio)
  g.frente(0.5, A - 0.5, H + 0.5, H + 1.5, 0, '#26272a', Material.barandal)
  for (let x = 0.5; x <= A - 0.4; x += (A - 1) / 4)
    g.caja(x - 0.07, -0.1, H + 0.3, x + 0.07, 0, 2 * H - 0.2, '#1e1f21', { detalle: true })
  // Atrás y a los lados: una ventana por piso.
  g.atras(2, A - 2, 1.0, 2.5, F, CRISTAL_GRIS, Material.vidrio)
  g.atras(2, A - 2, H + 0.8, 2 * H - 0.5, F, CRISTAL_GRIS, Material.vidrio)
  g.costado(3, F - 3, H + 0.8, 2 * H - 0.5, 0, -1, CRISTAL_GRIS, Material.vidrio)
  g.costado(3, F - 3, H + 0.8, 2 * H - 0.5, A, 1, CRISTAL_GRIS, Material.vidrio)
  return g.fin(A)
}

/**
 * La oficina de Querétaro Moderno (mira a -y): dos plantas blancas con costillas verticales, ventanas angostas en dos
 * filas, una planta baja de vidrio y, en el extremo, un volado de techo grueso sobre un rincón de vidrio. Sin logo ni
 * letras: el tablero del rótulo va liso.
 */
function modeloQueretaroModerno(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_QM
  const F = FONDO_DE_QM
  const H = 2 * PISO
  const BLANCO = '#f6f5f1'
  const MARCO = '#2b2d2f'
  const CRISTAL = '#33424f'
  g.caja(0, 0, 0, A, F, H, BLANCO, {
    azotea: true,
    colorAzotea: '#b7b6b0',
    borde: true,
    colorBorde: BLANCO,
  })
  // Planta baja: vidrio al fondo del rincón de la izquierda y puerta de vidrio; costillas que suben a la alta.
  g.frente(0.6, 6.2, 0.2, PISO - 0.5, 0, CRISTAL_GRIS, Material.vidrio)
  for (const x of [0.6, 2.4, 4.3, 6.2])
    g.caja(x - 0.06, -0.12, 0.15, x + 0.06, 0, PISO - 0.4, MARCO, { detalle: true })
  g.caja(0.6, -0.1, PISO - 0.4, 6.2, 0, PISO - 0.2, MARCO, { detalle: true })
  for (const x of [3.4, 5.6, 7.9]) g.caja(x, -0.3, 0, x + 0.18, 0, H, BLANCO, { detalle: true })
  // El tablero liso del rótulo, de perforado gris, y las ventanas angostas de dos filas.
  g.caja(0.9, -0.08, PISO + 0.45, 5.6, 0.02, H - 0.45, '#c9cccd', { detalle: true })
  for (const x of [7.1, 8.4, 9.7])
    for (const z of [0.9, 2.2, PISO + 0.9, PISO + 2.2])
      g.frente(x, x + 0.55, z, z + 0.95, 0, CRISTAL_GRIS, Material.vidrio)
  // El extremo: volado de techo grueso y rincón de vidrio de piso a techo.
  // Solo asoma por el frente y por abajo del techo: nada sobre la azotea ni más allá del extremo.
  g.caja(A - 3.4, -0.9, H - 0.45, A, 1, H - 0.1, BLANCO, {
    azotea: true,
    colorAzotea: '#b7b6b0',
  })
  g.caja(A - 0.1, 0.2, 0.2, A + 0.02, F - 0.2, H - 0.3, CRISTAL, { detalle: true })
  g.costado(1, F - 1, 0.5, H - 0.6, A + 0.03, 1, CRISTAL_GRIS, Material.vidrio)
  g.frente(A - 3.0, A - 0.2, 0.5, H - 0.6, 0, CRISTAL_GRIS, Material.vidrio)
  g.atras(1.5, A - 1.5, 0.9, 2.4, F, CRISTAL_GRIS, Material.vidrio)
  return g.fin(A)
}

/**
 * El cobertizo del vivero de Cactario (mira a -y): piso de concreto, pilares de concreto, techo de lámina translúcida
 * sobre vigas de acero, y hileras de bolsas negras con plantas de vivero, como en las fotos del lugar. Es abierto de los
 * cuatro lados: no lleva muros ni letreros.
 */
function modeloVivero(): ModeloCasa {
  const g = new Malla()
  const A = ANCHO_DE_VIVERO
  const F = FONDO_DE_VIVERO
  const CONCRETO = '#b9b3a6'
  // Gris oscuro: así se ve el techo en las dos aéreas, y el mapa se mira desde arriba.
  const LAMINA = '#5f6467'
  const ACERO = '#3d3f40'
  const ALTO = 3.4
  g.suelo(0, 0, A, F, 0.05, CONCRETO)
  const columnas = Math.round(A / 4.3)
  for (let i = 0; i <= columnas; i++)
    for (const y of [0.4, F - 0.4]) {
      const x = 0.4 + (i * (A - 0.8)) / columnas
      g.caja(x - 0.17, y - 0.17, 0.1, x + 0.17, y + 0.17, ALTO, CONCRETO, { detalle: true })
    }
  g.caja(0, 0, ALTO, A, F, ALTO + 0.12, ACERO, { detalle: true })
  g.caja(0.1, 0.1, ALTO + 0.12, A - 0.1, F - 0.1, ALTO + 0.2, LAMINA, {
    azotea: true,
    colorAzotea: LAMINA,
  })
  // Las hileras de bolsas: dos largas con pasillo en medio, con matas encima (los árboles de la flora miden 4,5 m o más).
  for (const y0 of [2.2, 7.4]) {
    g.caja(1.8, y0, 0.1, A - 4, y0 + 2.8, 0.45, '#1c1d1d', { detalle: true })
    for (let x = 2.8; x < A - 4; x += 2.6) g.planta(x, y0 + 1.4, 'dalea', 0.85, 0.45)
  }
  return g.fin(A)
}

/**
 * Los modelos, en el orden que usa el índice `modelo` de casas.bin: tres casas de Dos Aguas, dos alas de Altana y su
 * edificio de amenidades, las cuatro casas de Los Robles (Acacia, Olivo, Roble, Encino) con su casa club, el módulo de Condominio Sabbia y su zona de fogatero, y las dos casas de Zuri con su edificio de amenidades, la bahía de Xentric Anáhuac, su pabellón y su caseta de acceso, los cinco portales de entrada de los condominios y el pabellón la bahía de Paseo Zibatá y su OXXO.
 */
export function crearModelos(): ModeloCasa[] {
  return [
    modeloA(),
    modeloB(),
    modeloC(),
    modeloAla(false),
    modeloAla(true),
    modeloAmenidades(),
    modeloAcacia(),
    modeloOlivo(),
    modeloRoble(),
    modeloEncino(),
    modeloCasaClub(),
    modeloSabbia(),
    modeloFogatero(),
    modeloZuriA(),
    modeloZuriB(),
    modeloAmenidadesZuri(),
    modeloXentricBahia(),
    modeloXentricPabellon(),
    modeloXentricCaseta(),
    modeloPortalRobles(),
    modeloPortalAltana(),
    modeloPortalSabbia(),
    modeloPortalDosaguas(),
    modeloPortalZuri(),
    modeloPaseoPabellon(),
    modeloPaseoBahia(),
    modeloPaseoOxxo(),
    modeloXentricAnytime(),
    modeloXentricSuites(),
    modeloXentricTorre(),
    modeloPaseoBahia(true),
    modeloHeb(),
    modeloZielo(),
    modeloZielo(true),
    modeloZielo(true, true),
    modeloZielo(false, false, true),
    modeloTotem(),
    modeloAlmacen(),
    modeloBanco(),
    modeloPaseoBahia(false, 1),
    modeloEsquina(),
    modeloNwl(),
    modeloPaseoBahia(false, 2),
    modeloCondesa(),
    modeloCondesa(true),
    modeloEntradaPickspot(),
    modeloFoodtruck(true),
    modeloFoodtruck(),
    modeloWalmart(),
    modeloLoopAla(),
    modeloLoopTorre(),
    modeloOxxoBiznaga(),
    modeloAsturianoCeiba(),
    modeloAltusBloque(),
    modeloAltusAla(),
    modeloAltusCuerpo(),
    modeloMol(FONDO_DE_MOL_TORRE, true),
    modeloMol(FONDO_DE_MOL_ALA, true),
    modeloMolCuna(),
    modeloMolExtremo(),
    modeloMolDiagonal(),
    modeloEntradaIntercepta(),
    modeloPosteIntercepta(),
    modeloClubIntercepta(),
    modeloReactor(),
    modeloClarificador(),
    modeloCasetaPlanta(),
    modeloMuroIntercepta(),
    modeloTorreCarvani(ANCHO_DE_CARVANI_TORRE_1, FONDO_DE_CARVANI_TORRE_1, 6, false, '#a4574a'),
    modeloTorreCarvani(ANCHO_DE_CARVANI_CENTRAL, FONDO_DE_CARVANI_CENTRAL, 7, true),
    modeloEsqueletoCarvani(ANCHO_DE_CARVANI_TORRE_2, FONDO_DE_CARVANI_TORRE_2, 6, 3),
    modeloEsqueletoCarvani(ANCHO_DE_CARVANI_HOTEL, FONDO_DE_CARVANI_HOTEL, 6, 3),
    modeloEmergenciasCarvani(),
    modeloContenedorDeObra(),
    modeloGruaTorre(),
    modeloEsqueletoCarvani(ANCHO_DE_XENICA, FONDO_DE_XENICA, 2, 1, XENICA_VIGA),
    modeloSalonGolf(),
    modeloClubGolf(),
    modeloAlmacenGolf(),
    modeloLuna(true),
    modeloLuna(),
    modeloLuna(false, true),
    // La estructura de concreto en obra junto a Plaza Luna: la de Carvani en corrido, sin colores de acero.
    modeloEsqueletoCarvani(
      ANCHO_DE_XENICA,
      FONDO_DE_XENICA,
      2,
      1,
      CONCRETO_EN_OBRA,
      CONCRETO_EN_OBRA,
    ),
    modeloCondesa2(),
    modeloCasetaCondesa2(),
    modeloNandu(true),
    modeloNandu(false),
    modeloNandu(true, true),
    modeloMuroNandu(),
    modeloCapillaAnahuac(),
    modeloAnahuacA(),
    modeloAnahuacB(),
    modeloAnahuacC(),
    modeloAnahuacIDEA(),
    modeloLiderazgo(),
    modeloAnahuacABI(),
    modeloAnahuacEstacionamiento(),
    modeloAnahuacPolideportivo(),
    modeloAnahuacBanos(),
    modeloSanitariosJamadi(),
    modeloEscaladaJamadi(),
    modeloTorreJamadi(),
    modeloDiscovery(),
    modeloOficina(),
    modeloVivero(),
    modeloContenedorDoble(),
    modeloQueretaroModerno(),
  ]
}

/** Anchos de los modelos sin generar su geometría: lo que el generador de datos necesita para escalar. */
export const ANCHO_DE_MODELO: readonly number[] = [
  6,
  6.4,
  6.2,
  LARGO,
  LARGO,
  LARGO_AMENIDADES,
  ANCHO_DE_ROBLES,
  ANCHO_DE_ROBLES,
  ANCHO_DE_ROBLES,
  ANCHO_DE_ROBLES,
  LARGO_CLUB,
  ANCHO_DE_SABBIA,
  ANCHO_DE_FOGATERO,
  ANCHO_DE_ZURI_A,
  ANCHO_DE_ZURI_B,
  ANCHO_DE_AMENIDADES_ZURI,
  ANCHO_DE_XENTRIC,
  ANCHO_DE_PABELLON,
  ANCHO_DE_CASETA,
  ANCHO_DE_PORTAL_ROBLES,
  ANCHO_DE_PORTAL_ALTANA,
  ANCHO_DE_PORTAL_SABBIA,
  ANCHO_DE_PORTAL_DOSAGUAS,
  ANCHO_DE_PORTAL_ZURI,
  ANCHO_DE_PASEO_PABELLON,
  ANCHO_DE_PASEO_BAHIA,
  ANCHO_DE_PASEO_OXXO,
  ANCHO_DE_ANYTIME,
  ANCHO_DE_SUITES,
  ANCHO_DE_TORRE,
  ANCHO_DE_PASEO_BAHIA,
  ANCHO_DE_HEB,
  ANCHO_DE_ZIELO,
  ANCHO_DE_ZIELO,
  ANCHO_DE_ZIELO,
  ANCHO_DE_ZIELO,
  ANCHO_DE_TOTEM,
  ANCHO_DE_ALMACEN,
  ANCHO_DE_BANCO,
  ANCHO_DE_PASEO_BAHIA,
  ANCHO_DE_ESQUINA,
  ANCHO_DE_NWL,
  ANCHO_DE_PASEO_BAHIA,
  ANCHO_DE_CONDESA,
  ANCHO_DE_CONDESA,
  ANCHO_DE_ENTRADA_PICKSPOT,
  ANCHO_DE_FOODTRUCK,
  ANCHO_DE_FOODTRUCK,
  ANCHO_DE_WALMART,
  ANCHO_DE_LOOP_ALA,
  ANCHO_DE_LOOP_TORRE,
  ANCHO_DE_OXXO_BIZNAGA,
  ANCHO_DE_ASTURIANO_CEIBA,
  ANCHO_DE_ALTUS_BLOQUE,
  ANCHO_DE_ALTUS_ALA,
  ANCHO_DE_ALTUS_CUERPO,
  ANCHO_DE_MOL,
  ANCHO_DE_MOL,
  ANCHO_DE_MOL_CUNA,
  ANCHO_DE_MOL_EXTREMO,
  ANCHO_DE_MOL_DIAGONAL,
  ANCHO_DE_ENTRADA_INTERCEPTA,
  ANCHO_DE_POSTE_INTERCEPTA,
  ANCHO_DE_CLUB_INTERCEPTA,
  ANCHO_DE_REACTOR,
  ANCHO_DE_CLARIFICADOR,
  ANCHO_DE_CASETA_PLANTA,
  ANCHO_DE_MURO_INTERCEPTA,
  ANCHO_DE_CARVANI_TORRE_1,
  ANCHO_DE_CARVANI_CENTRAL,
  ANCHO_DE_CARVANI_TORRE_2,
  ANCHO_DE_CARVANI_HOTEL,
  ANCHO_DE_CARVANI_EMERGENCIAS,
  ANCHO_DE_CONTENEDOR_DE_OBRA,
  ANCHO_DE_GRUA_TORRE,
  ANCHO_DE_XENICA,
  ANCHO_DE_GOLF_SALON,
  ANCHO_DE_GOLF_CLUB,
  ANCHO_DE_GOLF_ALMACEN,
  ANCHO_DE_LUNA,
  ANCHO_DE_LUNA,
  ANCHO_DE_LUNA,
  ANCHO_DE_XENICA,
  ANCHO_DE_CONDESA2,
  ANCHO_DE_CASETA_CONDESA2,
  ANCHO_DE_NANDU,
  ANCHO_DE_NANDU,
  ANCHO_DE_PORTAL_NANDU,
  ANCHO_DE_MURO_NANDU,
  ANCHO_DE_CAPILLA,
  ANCHO_DE_ANAHUAC_A,
  ANCHO_DE_ANAHUAC_B,
  ANCHO_DE_ANAHUAC_C,
  ANCHO_DE_ANAHUAC_IDEA,
  ANCHO_DE_LIDERAZGO,
  ANCHO_DE_ANAHUAC_ABI,
  ANCHO_DE_ANAHUAC_ESTACIONAMIENTO,
  ANCHO_DE_ANAHUAC_POLIDEPORTIVO,
  ANCHO_DE_ANAHUAC_BANOS,
  ANCHO_DE_SANITARIOS_JAMADI,
  ANCHO_DE_ESCALADA_JAMADI,
  ANCHO_DE_TORRE_JAMADI,
  ANCHO_DE_DISCOVERY,
  ANCHO_DE_OFICINA,
  ANCHO_DE_VIVERO,
  ANCHO_DE_OFICINA,
  ANCHO_DE_QM,
]
