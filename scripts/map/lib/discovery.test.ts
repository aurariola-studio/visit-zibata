import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { disponerDiscovery } from './discovery.ts'
import { seMontanPoligonos } from './zuri.ts'

const EJE: [Punto, Punto] = [
  [500, 300],
  [501, 300],
]

describe('Discovery Center', () => {
  const c = disponerDiscovery(EJE, [])
  const caja = (anillo: readonly Punto[]) => {
    const xs = anillo.map((p) => p[0])
    const ys = anillo.map((p) => p[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
  }

  it('pone el edificio principal con la huella de Overture y las oficinas aparte', () => {
    // El principal, 13 módulos de oficina sobre huellas de Overture y 6 del lindero norte.
    expect(c.edificios).toHaveLength(20)
    const [x0, y0, x1, y1] = caja(c.edificios[0]?.anillo ?? [])
    expect(x1 - x0).toBeCloseTo(41.7, 1)
    expect(y1 - y0).toBeCloseTo(25.6, 1)
  })

  it('ningún edificio se monta sobre otro ni sobre un suelo de cajones', () => {
    const es = c.edificios
    for (let i = 0; i < es.length; i++)
      for (let j = i + 1; j < es.length; j++)
        expect(
          seMontanPoligonos(es[i]?.anillo ?? [], es[j]?.anillo ?? []),
          `${es[i]?.nombre} con ${es[j]?.nombre}`,
        ).toBe(false)
  })

  it('el contorno no entra al lote de Xathé, que empieza a 57,8 m al este del eje', () => {
    for (const p of c.contorno ?? []) expect(p[0] - EJE[0][0]).toBeLessThan(57.8)
  })

  it('el contorno de la zona encierra a todos los edificios', () => {
    for (const e of c.edificios)
      for (const p of e.anillo.slice(0, -1))
        expect(puntoEnPoligono(p[0], p[1], c.contorno ?? []), e.nombre).toBe(true)
  })

  it('cada edificio usa un índice que existe en la lista de modelos de su zona', () => {
    const zona = JSON.parse(readFileSync('data/geographic/conjuntos.json', 'utf8')).conjuntos.find(
      (z: { id: string }) => z.id === 'discovery-center',
    )
    for (const e of c.edificios) expect(zona.modelos[e.modelo ?? 0], e.nombre).toBeDefined()
  })

  it('todos sus anillos están cerrados y el césped de fondo va primero', () => {
    for (const s of c.suelos) expect(s.anillo[0], s.nombre).toEqual(s.anillo[s.anillo.length - 1])
    expect(c.suelos[0]?.superficie).toBe('cesped')
  })

  it('no monta ningún cajón ni árbol sobre un edificio', () => {
    const dentro = ([x, y]: Punto, [a, b, d, e]: readonly number[]) =>
      x > (a as number) && x < (d as number) && y > (b as number) && y < (e as number)
    const huellas = c.edificios.map((e) => caja(e.anillo))
    for (const arbol of c.arboles) expect(huellas.some((h) => dentro(arbol, h))).toBe(false)
    for (const suelo of c.suelos.filter((s) => s.superficie === 'estacionamiento')) {
      const [x0, y0, x1, y1] = caja(suelo.anillo)
      for (const [a, b, d, e] of huellas)
        expect(x1 <= a || x0 >= d || y1 <= b || y0 >= e).toBe(true)
    }
  })

  it('falla si una calle pisa un edificio', () => {
    const calle: Punto[] = [
      [480, 313],
      [520, 313],
    ]
    expect(() => disponerDiscovery(EJE, [calle])).toThrow(/calle/)
  })
})
