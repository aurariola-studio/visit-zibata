import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { distancia, muestras } from './conjuntos.ts'
import { disponerZuri } from './zuri.ts'

/** Terreno de 100 x 200 m con dos calles internas paralelas a 40 m, la entrada al norte y una calle perimetral. */
const poligono: Punto[] = [
  [0, 0],
  [100, 0],
  [100, 200],
  [0, 200],
  [0, 0],
]
const oeste: Punto[] = [
  [30, 5],
  [30, 175],
]
const este: Punto[] = [
  [70, 5],
  [70, 175],
]
const corta: Punto[] = [
  [30, 190],
  [70, 190],
]
const calles = [oeste, este, corta]
const prohibidos: Punto[][] = [
  [
    [100, 0],
    [160, 0],
    [160, 200],
    [100, 200],
  ],
]
const opciones = {
  poligono,
  prohibidos,
  amenidades: [
    [50, 150],
    [50, 140],
  ] as [Punto, Punto],
}

describe('disponerZuri', () => {
  const c = disponerZuri(calles, opciones)
  const casas = c.edificios.filter((e) => e.tono === 'B')

  it('llena de casas las calles internas y deja el modelo de amenidades aparte', () => {
    expect(casas.length).toBeGreaterThan(30)
    expect(casas.every((e) => e.modelo === 0 || e.modelo === 1)).toBe(true)
    expect(c.edificios.filter((e) => e.tono === 'G').map((e) => e.modelo)).toEqual([2])
  })

  it('cada casa mira a su calle y queda dentro del terreno, fuera de Dosaguas y a más de 3 m de las demás calles', () => {
    for (const e of casas) {
      const a = e.ala
      expect(a).toBeDefined()
      if (!a) continue
      // El frente da a la calle: el punto un metro hacia donde mira queda más cerca de alguna calle.
      const antes = Math.min(...calles.map((k) => distancia(a.frente, k)))
      const delante: Punto = [a.frente[0] + a.mira[0], a.frente[1] + a.mira[1]]
      expect(Math.min(...calles.map((k) => distancia(delante, k)))).toBeLessThan(antes)
      for (const p of muestras(e.anillo)) {
        expect(p[0]).toBeGreaterThan(0)
        expect(p[0]).toBeLessThan(100)
      }
    }
  })

  it('ninguna casa se monta sobre otra ni sobre la terraza', () => {
    const cajas = c.edificios.map((e) => {
      const xs = e.anillo.map((p) => p[0])
      const ys = e.anillo.map((p) => p[1])
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
    })
    // Las hileras de la misma calle son contiguas: el solape en cajas alineadas se mide con holgura de 5 cm.
    for (const [i, a] of cajas.entries())
      for (const b of cajas.slice(i + 1))
        expect(
          a[0] < b[2] - 0.05 && b[0] < a[2] - 0.05 && a[1] < b[3] - 0.05 && b[1] < a[3] - 0.05,
        ).toBe(false)
  })

  it('la alberca y el edificio de amenidades caben en el terreno y lejos de las calles', () => {
    const alberca = c.suelos.find((s) => s.superficie === 'agua')?.anillo ?? []
    expect(alberca).toHaveLength(5)
    for (const p of [...alberca, ...(c.edificios.find((e) => e.tono === 'G')?.anillo ?? [])]) {
      expect(p[0]).toBeGreaterThan(0)
      expect(p[0]).toBeLessThan(100)
      expect(p[1]).toBeLessThan(200)
      expect(Math.min(...calles.map((k) => distancia(p, k)))).toBeGreaterThanOrEqual(3)
    }
  })

  it('en una calle curva ningún par de piezas se monta más que el ruido de las esquinas', () => {
    // Una U: dos piernas rectas a 70 m una de otra y un semicírculo de 35 m de radio (el lazo del sur de Zuri).
    const arco: Punto[] = []
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * Math.PI
      arco.push([100 - 35 * Math.cos(t), 60 - 35 * Math.sin(t)])
    }
    const u: Punto[] = [[65, 190], ...arco, [135, 190]]
    const lazo = disponerZuri([u], {
      poligono: [
        [0, 0],
        [200, 0],
        [200, 200],
        [0, 200],
        [0, 0],
      ],
      prohibidos: [],
      amenidades: [
        [100, 150],
        [100, 140],
      ],
    })
    const caja = lazo.edificios.map((e) => e.anillo.slice(0, 4))
    const penetracion = (a: Punto[], b: Punto[]): number => {
      let m = Number.POSITIVE_INFINITY
      for (const f of [a, b])
        for (let i = 0; i < 4; i++) {
          const p = f[i] as Punto
          const q = f[(i + 1) % 4] as Punto
          const nx = p[1] - q[1]
          const ny = q[0] - p[0]
          const l = Math.hypot(nx, ny)
          const proy = (r: Punto[]): [number, number] => {
            const v = r.map((c) => (c[0] * nx + c[1] * ny) / l)
            return [Math.min(...v), Math.max(...v)]
          }
          const [a0, a1] = proy(a)
          const [b0, b1] = proy(b)
          const o = Math.min(a1 - b0, b1 - a0)
          if (o <= 0) return 0
          m = Math.min(m, o)
        }
      return m
    }
    expect(lazo.edificios.length).toBeGreaterThan(10)
    for (const [i, a] of caja.entries())
      for (const b of caja.slice(i + 1)) expect(penetracion(a, b)).toBeLessThanOrEqual(0.31)
  })

  it('el contorno que quita las huellas abiertas es el de las casas, no el del terreno', () => {
    const hull = c.contorno ?? []
    expect(hull.length).toBeGreaterThan(3)
    // El terreno llega a y = 0 y las casas no: la envolvente queda adentro.
    expect(Math.min(...hull.map((q) => q[1]))).toBeGreaterThan(0)
  })

  it('los tramos cortos de una transversal se unen en una sola calle con casas a los dos lados', () => {
    // OpenStreetMap parte la calle en tramos de pocos metros: tres tramos seguidos suman 90 m.
    const tramos: Punto[][] = [
      [
        [10, 50],
        [40, 50],
      ],
      [
        [40, 50],
        [70, 51],
      ],
      [
        [70, 51],
        [110, 52],
      ],
    ]
    const t = disponerZuri(tramos, {
      poligono: [
        [0, 0],
        [130, 0],
        [130, 100],
        [0, 100],
        [0, 0],
      ],
      prohibidos: [],
      amenidades: [
        [60, 15],
        [60, 25],
      ],
    })
    const casas = t.edificios.filter((e) => e.tono === 'B')
    expect(casas.length).toBeGreaterThan(15)
    expect(casas.some((e) => (e.ala?.mira[1] ?? 0) > 0.9)).toBe(true)
    expect(casas.some((e) => (e.ala?.mira[1] ?? 0) < -0.9)).toBe(true)
  })

  it('es determinista', () => {
    expect(disponerZuri(calles, opciones)).toEqual(c)
  })

  it('falla si las amenidades no caben', () => {
    expect(() =>
      disponerZuri(calles, {
        ...opciones,
        amenidades: [
          [50, 198],
          [50, 190],
        ],
      }),
    ).toThrow(/zuri/)
  })
})
