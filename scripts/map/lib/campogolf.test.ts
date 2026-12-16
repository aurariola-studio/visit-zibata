import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aLocal } from '../realismo/lib.ts'
import { disponerCampoGolf, type TrazosCampoGolf } from './campogolf.ts'
import type { Punto } from './casas.ts'
import { paths } from './paths.ts'

const ARCHIVOS = ['campo-golf.json', 'campo-golf-oeste.json', 'campo-golf-noroeste.json']
const trazos = ARCHIVOS.map(
  (a) => JSON.parse(readFileSync(paths.trazosDeGolf(a), 'utf8')) as TrazosCampoGolf,
)
const lago: Punto[] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
  [0, 0],
]
const campos = trazos.map((t) => ({ trazos: t, campo: disponerCampoGolf(t, lago, aLocal) }))

const dentro = (p: Punto, poligono: readonly Punto[]): boolean => {
  let adentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i] as Punto
    const [xj, yj] = poligono[j] as Punto
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      adentro = !adentro
  }
  return adentro
}
const centro = (a: readonly Punto[]): Punto => [
  a.reduce((s, p) => s + p[0], 0) / a.length,
  a.reduce((s, p) => s + p[1], 0) / a.length,
]

describe.each(campos)('campo de golf (%#)', ({ trazos: t, campo }) => {
  it('todo anillo va cerrado y con al menos tres puntos distintos', () => {
    for (const s of campo.suelos) {
      expect(s.anillo.length).toBeGreaterThanOrEqual(4)
      expect(s.anillo[0]?.join()).toBe(s.anillo.at(-1)?.join())
    }
  })

  it('cada trampa de arena cae sobre una calle o un green, mide menos de 50 m y no es un octágono', () => {
    const juego = campo.suelos
      .filter((s) => s.superficie === 'calle' || s.superficie === 'green')
      .map((s) => s.anillo)
    const arenas = campo.suelos.filter((s) => s.superficie === 'arena')
    expect(arenas.length).toBe(t.arena.length)
    for (const a of arenas) {
      expect(juego.some((p) => dentro(centro(a.anillo), p))).toBe(true)
      const xs = a.anillo.map((p) => p[0])
      const ys = a.anillo.map((p) => p[1])
      expect(
        Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
      ).toBeLessThan(50)
      expect(a.anillo.length).toBeGreaterThan(12)
    }
  })

  it('el rough va primero y une todo lo jugable en una sola mancha por tramo', () => {
    const nombres = campo.suelos.map((s) => s.superficie)
    expect(nombres[0]).toBe('rough')
    const rough = campo.suelos.filter((s) => s.superficie === 'rough')
    for (const s of campo.suelos.filter((c) => c.superficie === 'calle'))
      expect(rough.some((r) => dentro(centro(s.anillo), r.anillo))).toBe(true)
  })

  it('el pasto es zona despejada y el lago va después del pasto', () => {
    const calles = campo.suelos.filter((s) => s.superficie === 'calle')
    expect(calles.length).toBe(t.cesped.length + (t.cespedExacto?.length ?? 0))
    const verdes = campo.suelos.filter((s) => s.superficie === 'green').length
    expect(campo.despejado?.length).toBe(calles.length + t.tierra.length + verdes)
    const nombres = campo.suelos.map((s) => s.superficie)
    expect(nombres.lastIndexOf('calle')).toBeLessThan(nombres.indexOf('agua'))
    // Sin lago de OpenStreetMap (el de prueba va en la zona del lago) cuentan solo los trazados.
    expect(nombres.filter((n) => n === 'agua').length).toBe(1 + (t.agua?.length ?? 0))
  })
})

describe('las orillas se pegan a las veredas', () => {
  const vereda: Punto[] = [
    [-100, 0],
    [100, 0],
  ]
  // Un trazo cuadrado cuyo borde inferior queda a 5 m de la vereda y 3 m a un lado.
  const antes: [number, number][] = [
    [-40, 5],
    [40, 5],
    [40, 60],
    [-40, 60],
    [-40, 5],
  ]
  const enLngLat = (a: readonly Punto[]): [number, number][] =>
    a.map(([x, y]) => [-100.3350474 + x / 104150, 20.6754143 + y / 110700])
  it('el borde que queda cerca de la vereda cae sobre ella', () => {
    const calle = disponerCampoGolf(
      {
        bbox: [-100.337, 20.6754, -100.3345, 20.6762],
        cesped: [enLngLat(antes)],
        arena: [],
        tierra: [],
      },
      [],
      aLocal,
      [vereda.map(([x, y]) => aLocal(-100.3350474 + x / 104150, 20.6754143 + y / 110700))],
    ).suelos.find((s) => s.superficie === 'calle')
    const ys = (calle?.anillo ?? []).map((p) => p[1])
    const base = aLocal(-100.3350474, 20.6754143)[1]
    expect(Math.min(...ys.map((y) => Math.abs(y - base)))).toBeLessThan(1.5)
  })
})
