import { describe, expect, it } from 'vitest'
import {
  type Casa,
  disponerFraccionamiento,
  empaquetar,
  enElMundo,
  OPCIONES_POR_OMISION,
  type Punto,
  puntoEnPoligono,
} from './casas.ts'

const opciones = { ...OPCIONES_POR_OMISION, modelos: 3 }
/** Contorno de 90 x 220 m; la principal baja por x = 60 desde la entrada, en y = 0. */
const poligono: Punto[] = [
  [0, 20],
  [90, 20],
  [90, -200],
  [0, -200],
]
const eje: [Punto, Punto] = [
  [60, 0],
  [60, -100],
]
const T = 2 * opciones.retiro + 3 * opciones.modulo

const distanciaAPolilinea = (x: number, y: number, linea: Punto[]): number => {
  let d = Number.POSITIVE_INFINITY
  for (let i = 0; i + 1 < linea.length; i++) {
    const [ax, ay] = linea[i] as Punto
    const [bx, by] = linea[i + 1] as Punto
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2))
    d = Math.min(d, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))))
  }
  return d
}

describe('disponerFraccionamiento', () => {
  const r = disponerFraccionamiento(poligono, eje, opciones)

  it('pone una principal recta y laterales perpendiculares a ella, cada dos fondos más dos retiros', () => {
    const [principal, ...laterales] = r.calles
    expect(principal?.[0]).toEqual([60, 0])
    expect(principal?.[1]?.[0]).toBeCloseTo(60, 6)
    expect(laterales.length).toBeGreaterThanOrEqual(4)
    for (const l of laterales) {
      expect([60, 52]).toContainEqual(expect.closeTo(l[0]?.[0] ?? 0, 6)) // arrancan en la principal o, sobre el cruce, en el carril oeste
      expect(l[1]?.[1]).toBeCloseTo(l[0]?.[1] ?? 0, 6) // horizontales, o sea perpendiculares
      expect(l[1]?.[0]).toBeLessThan(2) // y llegan al borde del contorno
    }
    for (const [i, l] of laterales.slice(1).entries())
      expect((laterales[i]?.[0]?.[1] ?? 0) - (l[0]?.[1] ?? 0)).toBeCloseTo(T, 6)
    // La principal termina en la última lateral.
    expect(principal?.[1]?.[1]).toBeCloseTo(laterales.at(-1)?.[0]?.[1] ?? 0, 6)
  })

  it('pone cada casa de frente a una calle, al retiro, y con el giro paralelo a los ejes', () => {
    expect(r.casas.length).toBeGreaterThan(40)
    for (const c of r.casas) {
      // Más la entrada, que existe fuera de las calles generadas: sigue la principal hacia el norte.
      const entrada: Punto[] = [
        [60, 0],
        [60, 40],
      ]
      const d = Math.min(...[...r.calles, entrada].map((l) => distanciaAPolilinea(c.x, c.y, l)))
      expect(d).toBeCloseTo(opciones.retiro, 5)
      const vuelta = ((c.giro % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)
      expect(Math.min(vuelta, Math.PI / 2 - vuelta)).toBeLessThan(1e-6)
      expect(c.ancho).toBe(opciones.modulo)
      expect(c.fondo).toBeCloseTo((1.5 * opciones.modulo) / 10, 6)
    }
  })

  it('mantiene todos los lotes dentro del contorno y sin montarse', () => {
    expect(r.lotes).toHaveLength(r.casas.length)
    const centro = (l: Punto[]): Punto => [
      l.reduce((t, p) => t + p[0], 0) / 4,
      l.reduce((t, p) => t + p[1], 0) / 4,
    ]
    for (const l of r.lotes)
      for (const p of l) expect(puntoEnPoligono(p[0], p[1], poligono)).toBe(true)
    for (const [i, a] of r.lotes.entries())
      for (const [j, b] of r.lotes.entries())
        if (i !== j) expect(puntoEnPoligono(...centro(a), b)).toBe(false)
  })

  it('las hileras de laterales vecinas van de espaldas y se tocan', () => {
    // Dos casas en la misma columna cuyos frentes distan dos fondos tienen los fondos pegados.
    let tocan = 0
    for (const [i, a] of r.casas.entries())
      for (const [j, b] of r.casas.entries())
        if (
          i < j &&
          Math.abs(a.x - b.x) < 1e-6 &&
          Math.abs(Math.abs(a.y - b.y) - 2 * r.fondo) < 1e-6
        )
          tocan++
    expect(tocan).toBeGreaterThan(10)
  })

  it('no deja casas sueltas: cada una tiene vecina a un módulo en su hilera', () => {
    for (const [i, a] of r.casas.entries())
      expect(
        r.casas.some(
          (b, j) => j !== i && Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - opciones.modulo) < 1e-6,
        ),
      ).toBe(true)
  })

  it('forma parejas del mismo modelo y espejadas, y es determinista', () => {
    expect(disponerFraccionamiento(poligono, eje, opciones)).toEqual(r)
    const espejos = r.casas.filter((c) => c.espejo).length
    expect(espejos).toBeGreaterThan(r.casas.length / 3)
    expect(espejos).toBeLessThan((2 * r.casas.length) / 3)
    expect(new Set(r.casas.map((c) => c.modelo)).size).toBe(3)
  })

  it('no pone casas al oeste de la principal por encima de la entrada, ni más allá de su final', () => {
    const principal = r.calles[0] as Punto[]
    const final = principal[1]?.[1] ?? 0
    const alOeste = r.casas.filter((c) => Math.abs(Math.sin(c.giro) - 1) < 1e-6)
    expect(alOeste.length).toBeGreaterThan(0)
    for (const c of alOeste) {
      expect(c.y).toBeLessThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(final)
    }
  })

  it('un contorno que no cabe da cero casas', () => {
    const chico = disponerFraccionamiento(
      [
        [50, -5],
        [70, -5],
        [70, -20],
        [50, -20],
      ],
      eje,
      opciones,
    )
    expect(chico.casas).toHaveLength(0)
  })
})

describe('empaquetar', () => {
  const casa: Casa = {
    x: 105.04,
    y: -20.06,
    giro: Math.PI,
    modelo: 1,
    espejo: true,
    fondo: 1.05,
    ancho: 6.3,
  }

  it('escribe 8 bytes por casa, relativos al origen de la zona', () => {
    const b = empaquetar([casa], [100, -10], () => 6.3)
    expect(b).toHaveLength(8)
    expect(b.readInt16LE(0)).toBe(50)
    expect(b.readInt16LE(2)).toBe(-101)
    expect(b.readUInt8(4)).toBe(128)
    expect(b.readUInt8(5)).toBe(1)
    expect(b.readUInt8(6)).toBe(100)
    expect(b.readUInt8(7)).toBe(105)
  })
})

describe('enElMundo', () => {
  const casa: Casa = {
    x: 10,
    y: 20,
    giro: Math.PI / 2,
    modelo: 0,
    espejo: false,
    fondo: 1,
    ancho: 6,
  }

  it('el centro del frente del modelo cae en el punto de la casa, también en espejo', () => {
    for (const espejo of [false, true]) {
      const [x, y] = enElMundo({ ...casa, espejo }, 6, 3, 0)
      expect(x).toBeCloseTo(10)
      expect(y).toBeCloseTo(20)
    }
  })

  it('gira con la casa: lo que está delante del frente queda hacia donde mira', () => {
    const [x, y] = enElMundo(casa, 6, 4, -2)
    expect(x).toBeCloseTo(12)
    expect(y).toBeCloseTo(21)
    expect(enElMundo({ ...casa, espejo: true }, 6, 4, -2)[1]).toBeCloseTo(19)
  })
})

describe('puntoEnPoligono', () => {
  const ele: Punto[] = [
    [0, 0],
    [10, 0],
    [10, 4],
    [4, 4],
    [4, 10],
    [0, 10],
  ]
  it('distingue dentro y fuera, también en la concavidad', () => {
    expect(puntoEnPoligono(2, 2, ele)).toBe(true)
    expect(puntoEnPoligono(8, 2, ele)).toBe(true)
    expect(puntoEnPoligono(8, 8, ele)).toBe(false)
    expect(puntoEnPoligono(-1, 2, ele)).toBe(false)
  })
})
