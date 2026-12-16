import { expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { CARRIL_M, disponerGlorietaGeneral } from './glorietageneral.ts'

const oval = (a: number, b: number, n = 24): Punto[] => {
  const p = Array.from({ length: n }, (_, k): Punto => {
    const g = (2 * Math.PI * k) / n
    return [a * Math.cos(g), b * Math.sin(g)]
  })
  return [...p, p[0] as Punto]
}
const plantas = (c: ReturnType<typeof disponerGlorietaGeneral>) =>
  c.plantas?.flatMap((p) => p.sitios as Punto[]) ?? []

it('la isla es el anillo metido lo que ocupan los carriles, y nada se sale de ella', () => {
  const c = disponerGlorietaGeneral(oval(30, 20), 1)
  // Metida CARRIL_M por cada lado: semiejes de 25 y 15 (con holgura en las diagonales).
  const k = (p: Punto) => (p[0] / (30 - CARRIL_M)) ** 2 + (p[1] / (20 - CARRIL_M)) ** 2
  const deLaIsla = c.suelos.filter((s) => s.nombre !== 'Arroyo de la glorieta')
  expect(deLaIsla.map((s) => s.superficie)).toContain('cesped')
  for (const p of deLaIsla.flatMap((s) => s.anillo) as Punto[]) {
    expect(k(p)).toBeLessThan(1.1)
    expect(k(p)).toBeGreaterThan(0.5)
  }
  const arboles = plantas(c)
  expect(arboles.length).toBeGreaterThan(1)
  for (const p of arboles) expect(k(p)).toBeLessThan(1)
})

it('es repetible, pocos árboles y bien separados', () => {
  const a = disponerGlorietaGeneral(oval(20, 20), 7)
  expect(plantas(disponerGlorietaGeneral(oval(20, 20), 7))).toEqual(plantas(a))
  const arboles = plantas(a)
  expect(arboles.length).toBeLessThanOrEqual(5)
  for (const p of arboles)
    for (const q of arboles)
      if (p !== q) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(4)
})
