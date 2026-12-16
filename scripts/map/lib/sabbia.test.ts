import { describe, expect, it } from 'vitest'
import {
  FONDO_DE_CAJONES,
  FONDO_DE_SABBIA,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { distancia } from './conjuntos.ts'
import { disponerSabbia } from './sabbia.ts'

/** Con este eje el marco (u, v) del plano coincide con los metros locales. */
const eje: [Punto, Punto] = [
  [0, 0],
  [50, 0],
]

describe('disponerSabbia', () => {
  const c = disponerSabbia(eje)
  const modulos = c.edificios

  it('parte los bloques en módulos de cuatro niveles y pone una zona de fogatero aparte', () => {
    expect(modulos.length).toBeGreaterThan(25)
    const fogatero = modulos.filter((e) => e.modelo === 1)
    expect(fogatero.map((e) => e.nombre)).toEqual(['Zona de fogatero, módulo 1'])
    expect(fogatero[0]?.altura).toBeLessThan(1)
    for (const e of modulos.filter((e) => e.modelo === 0)) {
      expect(e.altura).toBeCloseTo(4 * PISO)
      expect(e.modelo === 0 || e.modelo === 1).toBe(true)
      expect(e.ala?.largo).toBeGreaterThan(10)
      expect(e.ala?.largo).toBeLessThan(24)
    }
    expect(c.suelos.map((s) => s.superficie).filter((x) => x !== 'asfalto')).toEqual([
      'concreto',
      'agua',
    ])
  })

  it('la alberca queda dentro del terreno, sobre el límite del monte (v >= 36)', () => {
    const alberca = c.suelos.find((s) => s.superficie === 'agua')?.anillo ?? []
    expect(Math.min(...alberca.map((p) => p[1]))).toBeGreaterThanOrEqual(36)
  })

  it('ningún módulo se monta sobre otro', () => {
    // Eje de separación entre dos rectángulos girados: basta mirar las normales de sus lados.
    const separados = (a: Punto[], b: Punto[]): boolean => {
      for (const r of [a, b]) {
        for (let i = 0; i < 4; i++) {
          const [p, q] = [r[i] as Punto, r[i + 1] as Punto]
          const n: Punto = [q[1] - p[1], p[0] - q[0]]
          const proy = (pts: Punto[]) => pts.slice(0, 4).map((x) => x[0] * n[0] + x[1] * n[1])
          const [pa, pb] = [proy(a), proy(b)]
          if (
            Math.max(...pa) <= Math.min(...pb) + 1e-6 ||
            Math.max(...pb) <= Math.min(...pa) + 1e-6
          )
            return true
        }
      }
      return false
    }
    for (const [i, a] of modulos.entries())
      for (const b of modulos.slice(i + 1))
        expect(separados(a.anillo, b.anillo), `${a.nombre} y ${b.nombre}`).toBe(true)
  })

  it('las filas de espaldas miran hacia afuera y las sencillas, hacia la calle más cercana', () => {
    for (const e of modulos.filter((m) => m.nombre.includes('fila'))) {
      const { frente, mira } = e.ala as NonNullable<typeof e.ala>
      const centro = e.anillo
        .slice(0, 4)
        .reduce<Punto>((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0])
      // El frente queda del lado hacia el que mira, respecto del centro del módulo.
      expect((frente[0] - centro[0]) * mira[0] + (frente[1] - centro[1]) * mira[1]).toBeGreaterThan(
        2,
      )
    }
    // El bloque sur (v = 45 a 58): una calle al sur lo hace mirar a -v, y una al norte, a +v.
    const sur = (calle: Punto[]) =>
      disponerSabbia(eje, [calle]).edificios.find((e) => e.nombre.startsWith('Bloque sur'))
    const abajo = sur([
      [55, 38],
      [105, 38],
    ])
    const arriba = sur([
      [55, 66],
      [105, 66],
    ])
    expect(abajo?.ala?.mira[1]).toBeLessThan(-0.9)
    expect(arriba?.ala?.mira[1]).toBeGreaterThan(0.9)
  })

  it('una calle que cruza un módulo hace fallar el build', () => {
    expect(() =>
      disponerSabbia(eje, [
        [
          [0, 51],
          [200, 51],
        ],
      ]),
    ).toThrow(/sabbia/)
  })

  it('ningún módulo se arrima a una zona vecina: queda la separación entre condominios', () => {
    // Un lote vecino pegado al primer módulo del bloque sur (u = 52 a 110, v = 45 a 58).
    const lote: Punto[] = [
      [40, 45],
      [50, 45],
      [50, 58],
      [40, 58],
      [40, 45],
    ]
    const conVecina = disponerSabbia(eje, [], [lote])
    expect(conVecina.edificios.length).toBe(modulos.length - 1)
    for (const e of conVecina.edificios)
      for (const q of e.anillo) expect(distancia(q, lote), e.nombre).toBeGreaterThanOrEqual(8)
  })

  it('los árboles quedan fuera de los módulos y repetir da lo mismo', () => {
    expect(c.arboles.length).toBeGreaterThan(10)
    for (const t of c.arboles)
      for (const e of modulos) expect(puntoEnPoligono(t[0], t[1], e.anillo), e.nombre).toBe(false)
    expect(disponerSabbia(eje)).toEqual(c)
    expect(c.contorno?.length).toBeGreaterThan(5)
  })

  it('los cajones van en el modelo: no quedan lotes aparte y una calle no puede pisarlos', () => {
    expect(c.suelos.some((x) => x.superficie === 'estacionamiento')).toBe(false)
    // A 6,5 m del frente del bloque sur (v = 45,25) el módulo libra la calle, pero sus cajones no.
    const pegada: Punto[] = [
      [55, 38.75],
      [105, 38.75],
    ]
    expect(() => disponerSabbia(eje, [pegada])).toThrow(/cajones/)
  })

  it('el estacionamiento toca el edificio y la calle, esté cerca o lejos', () => {
    for (const v of [37, 22]) {
      const d = disponerSabbia(eje, [
        [
          [0, v],
          [200, v],
        ],
      ])
      for (const e of d.edificios.filter((x) => x.nombre.startsWith('Bloque sur'))) {
        // El pavimento entra bajo el muro y bajo la calzada (que llega a 1,9 m del eje), en todo el ancho.
        const piso = d.suelos.find((x) => x.nombre === `Pavimento de ${e.nombre}`)
        expect(piso?.superficie, e.nombre).toBe('asfalto')
        const [muro1, muro2, ...calle] = (piso?.anillo ?? []).slice(0, -1) as Punto[]
        for (const q of [muro1, muro2] as Punto[])
          expect(q[1], e.nombre).toBeGreaterThan((e.ala?.frente[1] ?? 0) + 0.2)
        for (const q of calle) expect(q[1] - v, e.nombre).toBeLessThan(1.9)
        const { frente, fondo, cajones = 0 } = e.ala as NonNullable<typeof e.ala>
        const sale = (FONDO_DE_CAJONES * fondo) / FONDO_DE_SABBIA
        // Con la calle cerca, una sola hilera; con la calle lejos, la segunda llega a su orilla sin montarse.
        if (v === 37) expect(cajones, e.nombre).toBe(0)
        else {
          expect(cajones, e.nombre).toBeGreaterThanOrEqual(sale + 2)
          const aire = frente[1] - cajones - sale - v
          expect(aire, e.nombre).toBeGreaterThanOrEqual(1.89)
          expect(aire, e.nombre).toBeLessThan(2.16)
        }
      }
    }
  })
})
