import { describe, expect, it } from 'vitest'
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { FLORA } from '../../../src/features/map/realismo/flora.ts'
import type { Punto } from './casas.ts'
import { disponerConjunto, PASO_ARBOL, pegarALaCalle } from './conjuntos.ts'
import { DE_CONJUNTO } from './trees.ts'

/** Contorno real de Residencial Altana (OSM 653815742) en metros locales, anillo cerrado. */
const poligono: Punto[] = [
  [939.3, -423.5],
  [913.7, -400.4],
  [882.4, -372.5],
  [799.2, -295.2],
  [790.5, -306],
  [774.2, -320.1],
  [761.7, -329.4],
  [746.5, -339.3],
  [735.4, -345.2],
  [764.2, -383.1],
  [796, -424.1],
  [840.9, -477.5],
  [860.4, -500.2],
  [892.7, -473.9],
  [919.1, -446.2],
  [939.3, -423.5],
]
const eje: [Punto, Punto] = [
  [799.2, -295.2],
  [939.3, -423.5],
]

const distanciaAlContorno = (p: Punto): number => {
  let d = Number.POSITIVE_INFINITY
  for (let i = 0; i + 1 < poligono.length; i++) {
    const [ax, ay] = poligono[i] as Punto
    const [bx, by] = poligono[i + 1] as Punto
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2))
    d = Math.min(d, Math.hypot(p[0] - (ax + t * (bx - ax)), p[1] - (ay + t * (by - ay))))
  }
  return d
}

describe('disponerConjunto', () => {
  const c = disponerConjunto(poligono, eje)

  it('pone 24 edificios de tres niveles en cuatro columnas, tres beige y una blanca', () => {
    const viviendas = c.edificios.filter((e) => e.tono === 'A' || e.tono === 'B')
    expect(viviendas).toHaveLength(24)
    expect(viviendas.filter((e) => e.tono === 'A')).toHaveLength(18)
    expect(viviendas.filter((e) => e.tono === 'B')).toHaveLength(6)
    expect(new Set(viviendas.map((e) => e.altura))).toEqual(new Set([3 * PISO]))
    expect(c.andadores).toHaveLength(4)
  })

  it('planta troncos a 5,5 m o más, dentro del terreno, lejos de los andadores y de toda pieza', () => {
    expect(c.arboles.length).toBeGreaterThan(60)
    for (const [i, a] of c.arboles.entries()) {
      expect(distanciaAlContorno(a)).toBeGreaterThanOrEqual(2.5)
      for (const b of c.arboles.slice(i + 1))
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(5.4)
      for (const w of c.andadores) {
        const [p, q] = w.linea as [Punto, Punto]
        const t = Math.max(
          0,
          Math.min(
            1,
            ((a[0] - p[0]) * (q[0] - p[0]) + (a[1] - p[1]) * (q[1] - p[1])) /
              ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2),
          ),
        )
        expect(
          Math.hypot(a[0] - (p[0] + t * (q[0] - p[0])), a[1] - (p[1] + t * (q[1] - p[1]))),
        ).toBeGreaterThanOrEqual(4.4)
      }
    }
    // Repetir da lo mismo.
    expect(disponerConjunto(poligono, eje).arboles).toEqual(c.arboles)
  })

  it('la mezcla de los conjuntos no monta copas: dos de las mayores caben entre troncos vecinos', () => {
    const radios = DE_CONJUNTO.map((e) => FLORA[e].radio[1])
    expect(2 * Math.max(...radios)).toBeLessThanOrEqual(PASO_ARBOL)
  })

  it('pone el edificio de amenidades junto a la pérgola, con el frente hacia afuera de su huella', () => {
    const todos = c.edificios.filter((e) => e.tono === 'G')
    expect(todos).toHaveLength(1)
    const am = todos[0] as (typeof c.edificios)[number]
    expect(am.altura).toBeGreaterThanOrEqual(PISO)
    expect(am.ala).toMatchObject({ largo: 11, fondo: 9 })
    expect(c.pergolas).toHaveLength(1)
    const { frente, mira } = am.ala as NonNullable<typeof am.ala>
    const centro: Punto = [
      am.anillo.slice(0, 4).reduce((t, q) => t + q[0], 0) / 4,
      am.anillo.slice(0, 4).reduce((t, q) => t + q[1], 0) / 4,
    ]
    // El frente es el borde de la huella que mira hacia afuera: de ahí el modelo crece hacia adentro, no al revés.
    expect(Math.hypot(frente[0] - centro[0], frente[1] - centro[1])).toBeCloseTo(4.5, 6)
    expect((frente[0] - centro[0]) * mira[0] + (frente[1] - centro[1]) * mira[1]).toBeCloseTo(
      4.5,
      6,
    )
  })

  it('deja cada pieza entera dentro del terreno, a más de un metro del borde', () => {
    const piezas = [
      ...c.edificios.map((e) => e.anillo),
      ...c.suelos.map((s) => s.anillo),
      ...c.pergolas.map((p) => p.anillo),
      ...c.andadores.map((a) => a.linea),
    ]
    expect(piezas.length).toBeGreaterThan(30)
    for (const anillo of piezas)
      for (const p of anillo) expect(distanciaAlContorno(p)).toBeGreaterThan(1)
  })

  it('no monta un edificio sobre otro ni sobre las amenidades', () => {
    const u: Punto = [
      (eje[1][0] - eje[0][0]) / Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1]),
      (eje[1][1] - eje[0][1]) / Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1]),
    ]
    // En el marco del plano cada pieza es un rectángulo: se compara por sus extremos.
    const caja = (anillo: Punto[]) => {
      const us = anillo.map((p) => (p[0] - eje[0][0]) * u[0] + (p[1] - eje[0][1]) * u[1])
      const vs = anillo.map((p) => -(p[0] - eje[0][0]) * u[1] + (p[1] - eje[0][1]) * u[0])
      return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)] as const
    }
    const cajas = [
      ...c.edificios.map((e) => ({ n: e.nombre, b: caja(e.anillo) })),
      ...c.suelos
        .filter((s) => s.superficie !== 'agua')
        .map((s) => ({ n: s.nombre, b: caja(s.anillo) })),
      ...c.pergolas.map((p) => ({ n: p.nombre, b: caja(p.anillo) })),
    ]
    for (const [i, a] of cajas.entries())
      for (const b of cajas.slice(i + 1)) {
        // Tocarse por el borde no es montarse: el edificio de amenidades va pegado a la pérgola.
        const e = 1e-6
        const montan =
          a.b[0] < b.b[2] - e && b.b[0] < a.b[2] - e && a.b[1] < b.b[3] - e && b.b[1] < a.b[3] - e
        expect(montan, `${a.n} con ${b.n}`).toBe(false)
      }
  })

  it('da a cada edificio su ala: 16 x 9 m, mirando al andador de su columna', () => {
    const alas = c.edificios.filter((e) => e.ala && e.tono !== 'G')
    expect(alas).toHaveLength(24)
    for (const { ala, nombre } of alas) {
      const { largo, fondo, mira, frente } = ala as NonNullable<typeof ala>
      expect([largo, fondo], nombre).toEqual([16, 9])
      expect(Math.hypot(mira[0], mira[1])).toBeCloseTo(1, 6)
      // El frente queda a 2,5 m del eje del andador: dos alas se miran a 5 m de distancia.
      const enfrente = alas.filter(
        (o) =>
          o !== alas.find((e) => e.nombre === nombre) &&
          Math.hypot(
            (o.ala as NonNullable<typeof ala>).frente[0] - frente[0],
            (o.ala as NonNullable<typeof ala>).frente[1] - frente[1],
          ) < 5.01,
      )
      expect(enfrente, nombre).toHaveLength(1)
    }
  })

  it('falla si una calle atraviesa el terreno donde va una pieza', () => {
    const d = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
    const u: Punto = [(eje[1][0] - eje[0][0]) / d, (eje[1][1] - eje[0][1]) / d]
    // Una calle a 40 m del borde que corre a lo largo de todo el terreno, justo sobre las alas.
    const en = (a: number, v: number): Punto => [
      eje[0][0] + a * u[0] + v * u[1],
      eje[0][1] + a * u[1] - v * u[0],
    ]
    expect(() => disponerConjunto(poligono, eje, [[en(30, 40), en(170, 40)]])).toThrow(/calle/)
  })

  it('falla si un tramo de calle termina dentro de una pieza sin tocar su borde', () => {
    const cancha = c.suelos.find((x) => x.nombre === 'Cancha')?.anillo as Punto[]
    const centro: Punto = [
      cancha.slice(0, 4).reduce((t, q) => t + q[0], 0) / 4,
      cancha.slice(0, 4).reduce((t, q) => t + q[1], 0) / 4,
    ]
    expect(() =>
      disponerConjunto(poligono, eje, [[centro, [centro[0] + 0.5, centro[1] + 0.5]]]),
    ).toThrow(/termina dentro de "Cancha"/)
  })

  it('repite lo mismo y falla si el contorno no cabe', () => {
    expect(disponerConjunto(poligono, eje)).toEqual(c)
    const chico = poligono.map((p): Punto => [p[0] * 0.2 + 640, p[1] * 0.2 - 310])
    expect(() => disponerConjunto(chico, [chico[3] as Punto, chico[0] as Punto])).toThrow(
      /se sale del contorno/,
    )
  })
})

describe('pegarALaCalle', () => {
  const calle: Punto[] = [
    [-50, 10],
    [50, 10],
  ]
  it('avanza hasta quedar a la distancia pedida del eje de la calle', () => {
    const t = pegarALaCalle((y) => [0, y], [calle], 1.97, 0, 20)
    expect(t).toBeGreaterThan(10 - 1.97 - 0.05)
    expect(t).toBeLessThan(10 - 1.97 + 0.05)
  })
  it('funciona hacia valores decrecientes y sin calles devuelve el tope', () => {
    expect(pegarALaCalle((y) => [0, y], [calle], 2, 20, 0)).toBeCloseTo(12, 1)
    expect(pegarALaCalle((y) => [0, y], [], 2, 0, 20)).toBe(20)
  })
})
