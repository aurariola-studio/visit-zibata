import { expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { disponerGlorietaAnillo, RADIO_M } from './glorietaanillo.ts'

const glorieta = disponerGlorietaAnillo([[0, 0]])
const sitios = (especie: string) =>
  (glorieta.plantas?.find((p) => p.especie === especie)?.sitios ?? []) as Punto[]
const ARBOLES = ['fresno', 'cazahuate', 'mezquite', 'pirul'].flatMap(sitios)

it('nada se sale de la isla y los árboles no cruzan el bordillo', () => {
  const puntos = [
    ...glorieta.suelos.filter((s) => s.superficie !== 'asfalto').flatMap((s) => s.anillo),
    ...(glorieta.elevadas ?? []).flatMap((e) => e.anillo),
    ...(glorieta.plantas ?? []).flatMap((p) => p.sitios),
  ]
  for (const p of puntos as Punto[]) expect(Math.hypot(...p)).toBeLessThan(RADIO_M + 0.05)
  for (const p of ARBOLES) expect(Math.hypot(...p)).toBeLessThan(22.5)
})

it('es un bosquecillo: muchos árboles, de la lista aprobada, y el claro del sur queda libre', () => {
  expect(ARBOLES.length).toBeGreaterThan(35)
  for (const p of ARBOLES) {
    const g = ((Math.atan2(p[1], p[0]) * 180) / Math.PI + 360) % 360
    if (Math.hypot(...p) > 10) expect(g > 195 && g < 245).toBe(false)
  }
})

it('el seto es de matas y las piedras quedan detrás, con magueyes al pie', () => {
  expect(sitios('salvia').length).toBeGreaterThan(8)
  const piedras = (glorieta.elevadas ?? []).filter((e) => e.tipo === 'rocaosc')
  expect(piedras).toHaveLength(5)
  // Piedras sueltas, no un muro: ninguna pasa de 5 m de largo.
  for (const p of piedras) {
    const xs = (p.anillo as Punto[]).map((q) => q[0])
    const ys = (p.anillo as Punto[]).map((q) => q[1])
    expect(
      Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
    ).toBeLessThan(5)
  }
  expect(sitios('maguey').length).toBeGreaterThan(3)
  for (const m of sitios('maguey')) expect(Math.hypot(...m)).toBeGreaterThan(17.5)
  for (const m of sitios('salvia')) expect(Math.hypot(...m)).toBeGreaterThan(21)
})
