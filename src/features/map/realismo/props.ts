/**
 * Biblioteca de modelos de pocos polígonos (prototipo): luminaria, árbol de calle, food truck y pérgola.
 *
 * Cada modelo es una sola malla de triángulos con color por vértice y sombreado ya horneado (la cara que
 * mira al sol más clara, la de abajo más oscura), así que dibujarlo no necesita luz ni textura: una
 * instancia son posición, giro y escala. La idea es dibujar un modelo por tipo y repetirlo, como ya se
 * hace con los árboles, en vez de mandar volúmenes distintos por cada pieza en las teselas.
 *
 * Unidades en metros, z hacia arriba, el modelo apoyado en z = 0 y centrado en x, y.
 */
export type Color = readonly [number, number, number]

export interface Malla {
  /** x, y, z por vértice, tres vértices por triángulo (sin índices). */
  posiciones: Float32Array
  /** r, g, b (0 a 255) por vértice, con el sombreado horneado. */
  colores: Uint8Array
}

const SOL: Color = [0.45, -0.55, 0.7]

class Constructor {
  readonly tri: number[] = []
  readonly col: number[] = []

  /** Un triángulo con el sombreado de su normal: arriba y hacia el sol, claro; abajo, oscuro. */
  triangulo(a: Color, b: Color, c: Color, color: Color): void {
    const u: Color = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v: Color = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n: Color = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ]
    const largo = Math.hypot(...n) || 1
    const nz = n[2] / largo
    const sol = (n[0] * SOL[0] + n[1] * SOL[1] + n[2] * SOL[2]) / (largo * Math.hypot(...SOL))
    const k = Math.min(1.15, Math.max(0.35, 0.62 + 0.28 * Math.max(sol, 0) + 0.22 * nz))
    for (const p of [a, b, c]) {
      this.tri.push(p[0], p[1], p[2])
      this.col.push(
        Math.min(255, color[0] * k),
        Math.min(255, color[1] * k),
        Math.min(255, color[2] * k),
      )
    }
  }

  quad(a: Color, b: Color, c: Color, d: Color, color: Color): void {
    this.triangulo(a, b, c, color)
    this.triangulo(a, c, d, color)
  }

  /** Caja alineada con los ejes, de (x0, y0, z0) a (x1, y1, z1). Cinco caras: sin la de abajo. */
  caja(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Color): void {
    const p = (x: number, y: number, z: number): Color => [x, y, z]
    this.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color)
    this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), color)
    this.quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), color)
    this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), color)
    this.quad(p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), color)
  }

  /** Prisma de `lados` caras con eje vertical; el radio de arriba puede ser distinto (tronco, cono). */
  prisma(
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    r0: number,
    r1: number,
    lados: number,
    color: Color,
    tapa = true,
  ): void {
    for (let i = 0; i < lados; i++) {
      const a0 = (i / lados) * Math.PI * 2
      const a1 = ((i + 1) / lados) * Math.PI * 2
      const p = (a: number, r: number, z: number): Color => [
        cx + Math.cos(a) * r,
        cy + Math.sin(a) * r,
        z,
      ]
      this.quad(p(a0, r0, z0), p(a1, r0, z0), p(a1, r1, z1), p(a0, r1, z1), color)
      if (tapa && r1 > 0) this.triangulo([cx, cy, z1], p(a0, r1, z1), p(a1, r1, z1), color)
    }
  }

  /** Cilindro tumbado sobre el eje y (ruedas). */
  rueda(
    cx: number,
    cy: number,
    cz: number,
    r: number,
    ancho: number,
    lados: number,
    color: Color,
  ): void {
    for (let i = 0; i < lados; i++) {
      const a0 = (i / lados) * Math.PI * 2
      const a1 = ((i + 1) / lados) * Math.PI * 2
      const p = (a: number, y: number): Color => [
        cx + Math.cos(a) * r,
        cy + y,
        cz + Math.sin(a) * r,
      ]
      this.quad(p(a0, -ancho / 2), p(a1, -ancho / 2), p(a1, ancho / 2), p(a0, ancho / 2), color)
      this.triangulo([cx, cy + ancho / 2, cz], p(a0, ancho / 2), p(a1, ancho / 2), color)
      this.triangulo([cx, cy - ancho / 2, cz], p(a1, -ancho / 2), p(a0, -ancho / 2), color)
    }
  }

  /** Icosaedro (20 caras) con radios distintos por eje: la copa de un árbol. */
  copa(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: Color): void {
    const t = (1 + Math.sqrt(5)) / 2
    const base: Color[] = [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ]
    const cara = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ]
    const v = (i: number): Color => {
      const [x = 0, y = 0, z = 0] = base[i] ?? [0, 0, 0]
      const n = Math.hypot(x, y, z)
      return [cx + (x / n) * rx, cy + (y / n) * ry, cz + (z / n) * rz]
    }
    for (const [a = 0, b = 0, c = 0] of cara) this.triangulo(v(a), v(b), v(c), color)
  }

  malla(): Malla {
    return {
      posiciones: new Float32Array(this.tri),
      colores: new Uint8Array(this.col.map(Math.round)),
    }
  }
}

export const triangulos = (m: Malla): number => m.posiciones.length / 9

const GRIS: Color = [120, 124, 128]
const GRIS_OSCURO: Color = [64, 68, 72]

/** Luminaria de calle: poste, brazo y cabeza. Con `doble`, dos brazos (la del camellón). */
export function luminaria(doble = false): Malla {
  const c = new Constructor()
  c.prisma(0, 0, 0, 0.25, 0.14, 0.14, 8, GRIS_OSCURO, false)
  c.prisma(0, 0, 0.25, 6.4, 0.08, 0.06, 8, GRIS, true)
  for (const lado of doble ? [-1, 1] : [1]) {
    c.caja(lado > 0 ? 0 : -1.5, -0.04, 6.3, lado > 0 ? 1.5 : 0, 0.04, 6.42, GRIS)
    c.caja(lado > 0 ? 1.1 : -1.9, -0.17, 6.2, lado > 0 ? 1.9 : -1.1, 0.17, 6.32, [236, 232, 196])
  }
  return c.malla()
}

/** Árbol de calle: tronco y tres lóbulos de copa, de un verde que va de oscuro a claro. */
export function arbolDeCalle(): Malla {
  const c = new Constructor()
  c.prisma(0, 0, 0, 2.6, 0.2, 0.13, 6, [96, 72, 52], false)
  c.copa(0, 0, 3.9, 2.6, 2.5, 1.7, [62, 112, 44])
  c.copa(1.1, 0.5, 5, 1.8, 1.7, 1.3, [86, 136, 52])
  c.copa(-1.0, -0.6, 5.2, 1.6, 1.6, 1.2, [106, 150, 62])
  return c.malla()
}

/** Food truck: caja con cabina, ventana de servicio, toldo, equipo en el techo y cuatro ruedas. */
export function foodTruck(): Malla {
  const c = new Constructor()
  const carroceria: Color = [226, 196, 120]
  c.caja(-2.6, -1.05, 0.55, 1.5, 1.05, 2.85, carroceria)
  c.caja(1.5, -1.0, 0.55, 3.0, 1.0, 1.75, [210, 90, 70])
  c.quad([2.2, -1.0, 1.75], [3.0, -1.0, 1.75], [3.0, 1.0, 1.75], [2.2, 1.0, 1.75], [210, 90, 70])
  c.quad(
    [1.5, -0.95, 1.75],
    [2.2, -0.95, 1.75],
    [2.2, -0.95, 2.4],
    [1.5, -0.95, 2.4],
    [150, 190, 210],
  )
  c.caja(-1.8, -1.08, 1.35, 0.6, -1.04, 2.25, [40, 44, 48])
  c.caja(-2.0, -1.55, 2.35, 0.8, -1.05, 2.42, [196, 64, 58])
  c.caja(-1.6, -0.4, 2.85, -0.6, 0.4, 3.25, GRIS)
  for (const x of [-1.6, 1.9])
    for (const y of [-0.95, 0.95]) c.rueda(x, y, 0.45, 0.45, 0.3, 8, [28, 28, 30])
  return c.malla()
}

/** Pérgola: cuatro columnas y un techo de listones. Mide 4 m por 3 m y tiene 2,6 m hasta la losa. */
export function pergola(): Malla {
  const c = new Constructor()
  const madera: Color = [86, 68, 56]
  for (const x of [-1.9, 1.9])
    for (const y of [-1.4, 1.4]) c.caja(x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, 2.6, [133, 134, 127])
  for (const y of [-1.5, 1.5]) c.caja(-2.1, y - 0.1, 2.6, 2.1, y + 0.1, 2.85, madera)
  for (let i = 0; i < 9; i++) {
    const x = -1.9 + i * 0.475
    c.caja(x - 0.07, -1.45, 2.85, x + 0.07, 1.45, 3.0, madera)
  }
  return c.malla()
}

export const BIBLIOTECA = { luminaria, arbolDeCalle, foodTruck, pergola } as const
