import { expect, it } from 'vitest'
import {
  ALTURA_DE_TRABE,
  ALTURA_TOTEM_ENTRADA,
  CAJAS_DE_ENTRADA,
  disponerEntrada,
  T_CENTRO,
  T_ENTRADA,
  T_REMATE,
  T_SALIDA,
  T_TOTEM,
} from './entrada.ts'

const c = disponerEntrada([
  [100, 50],
  [110, 50],
])

it('el tótem de la entrada llega a 25 m y la trabe cruza a 5,6 m', () => {
  expect(Math.max(...(c.elevadas ?? []).map((e) => e.height))).toBe(ALTURA_TOTEM_ENTRADA)
  const trabe = CAJAS_DE_ENTRADA.find((e) => e.tipo === 'concreto' && e.base === ALTURA_DE_TRABE)
  expect(trabe).toBeDefined()
})

it('los dos arcos, el de entrada y el de salida, quedan libres entre el tótem, el centro y el remate', () => {
  expect(T_CENTRO[0] - T_TOTEM[1]).toBeGreaterThan(T_ENTRADA[1] - T_ENTRADA[0])
  expect(T_REMATE[0] - T_CENTRO[1]).toBeGreaterThan(T_SALIDA[1] - T_SALIDA[0])
  expect(T_ENTRADA[0]).toBeGreaterThan(T_TOTEM[1])
  expect(T_SALIDA[0]).toBeGreaterThan(T_CENTRO[1])
  expect(T_SALIDA[1]).toBeLessThan(T_REMATE[0])
  // Ninguna pieza que no sea la trabe cae en los carriles de un arco por encima de la raya de las isletas y las plumas.
  for (const e of CAJAS_DE_ENTRADA) {
    if (e.base >= ALTURA_DE_TRABE || e.s[0] >= 4 || e.s[1] <= -1.2) continue
    for (const [a, b] of [T_ENTRADA, T_SALIDA]) {
      expect(e.t[1] <= (a as number) || e.t[0] >= (b as number)).toBe(true)
    }
  }
})

it('el centro lleva tablillas de madera clara y oscura en sus dos caras, con huecos', () => {
  const tablillas = CAJAS_DE_ENTRADA.filter(
    (e) =>
      (e.tipo === 'madera' || e.tipo === 'miel') &&
      e.height - e.base < 0.4 &&
      e.t[0] >= T_CENTRO[0] &&
      e.t[1] <= T_CENTRO[1],
  )
  expect(tablillas.length).toBeGreaterThan(120)
  expect(tablillas.some((e) => e.s[1] <= 0)).toBe(true)
  expect(tablillas.some((e) => e.s[0] >= 3)).toBe(true)
  expect(new Set(tablillas.map((e) => e.tipo)).size).toBe(2)
  // No quedan encimadas en la misma hilera: entre dos tablillas seguidas hay un hueco.
  const hilera = tablillas.filter((e) => e.s[1] <= 0 && Math.abs(e.base - 1.5) < 0.06)
  const orden = [...hilera].sort((x, y) => x.t[0] - y.t[0])
  for (let i = 1; i < orden.length; i++) {
    expect((orden[i] as (typeof orden)[0]).t[0]).toBeGreaterThan(
      (orden[i - 1] as (typeof orden)[0]).t[1],
    )
  }
})

it('cada arco tiene sus tres plumas, una por carril, a rayas blancas y rojas', () => {
  const plumas = CAJAS_DE_ENTRADA.filter(
    (e) => (e.tipo === 'reja' || e.tipo === 'coral') && e.base === 1,
  )
  for (const [lado, signo] of [
    ['entrada', 1],
    ['salida', -1],
  ] as const) {
    const de = plumas.filter((e) => (signo === 1 ? e.s[0] > 0 : e.s[1] < 0))
    expect(de.length, lado).toBeGreaterThan(10)
    expect(
      de.some((e) => e.tipo === 'coral'),
      lado,
    ).toBe(true)
    // Las plumas de un arco cubren sus tres carriles (de la orilla a la orilla de la calzada, con las isletas).
    const [ta, tb] = signo === 1 ? T_ENTRADA : T_SALIDA
    expect(Math.min(...de.map((e) => e.t[0]))).toBeCloseTo(ta, 5)
    expect(Math.max(...de.map((e) => e.t[1]))).toBeCloseTo(tb, 5)
  }
})
it('cada pieza es un rectángulo cerrado y se coloca en el marco de la calzada', () => {
  for (const e of c.elevadas ?? []) {
    expect(e.anillo.length).toBe(5)
    expect(e.anillo[0]).toEqual(e.anillo[4])
    expect(e.height).toBeGreaterThan(e.base)
  }
  // Con la calzada hacia el este, `s` es x y `t` es y: el tótem queda al sur y el centro y el remate al norte.
  const y = (tipo: string) =>
    (c.elevadas ?? []).filter((e) => e.tipo === tipo).flatMap((e) => e.anillo.map((p) => p[1]))
  expect(Math.max(...y('terracota'))).toBeLessThan(50)
  expect(Math.min(...y('portal'))).toBeGreaterThan(50)
})
