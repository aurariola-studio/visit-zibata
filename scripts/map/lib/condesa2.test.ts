import { describe, expect, it } from 'vitest'
import { disponerCondesa2 } from './condesa2.ts'

describe('Condesa II', () => {
  const c = disponerCondesa2([
    [0, 0],
    [10, 0],
  ])

  it('son 27 módulos de departamentos y la caseta', () => {
    expect(c.edificios.filter((e) => e.modelo === 0)).toHaveLength(27)
    expect(c.edificios.filter((e) => e.modelo === 1)).toHaveLength(1)
  })

  it('el muro se abre en la entrada y la caseta queda en ese hueco', () => {
    const [muro] = c.muros ?? []
    const [primero, ultimo] = [muro?.[0], muro?.at(-1)]
    expect((primero?.[0] ?? 0) - (ultimo?.[0] ?? 0)).toBeGreaterThan(12)
    const caseta = c.edificios.find((e) => e.modelo === 1)
    for (const [a] of caseta?.anillo ?? []) {
      expect(a).toBeGreaterThan((ultimo?.[0] ?? 0) - 0.1)
      expect(a).toBeLessThan((primero?.[0] ?? 0) + 0.1)
    }
  })
})
