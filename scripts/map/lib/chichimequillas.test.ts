import { expect, it } from 'vitest'
import {
  CAJAS_DE_CHICHIMEQUILLAS,
  disponerChichimequillas,
  ENTRADA_A,
  ENTRADA_B,
  SALIDA_A,
  SALIDA_B,
  sDeLinea,
  TECHO,
  TORRES,
  VIAS,
} from './chichimequillas.ts'

// El marco de este eje es el del mundo corrido a (100, 50): s es x y t es y.
const calzadas: Record<number, [number, number][]> = {
  [VIAS.entra]: [
    [40, 50 + ENTRADA_A],
    [160, 50 + ENTRADA_A + 1],
  ],
  [VIAS.sale]: [
    [160, 50 + SALIDA_A + 1.2],
    [40, 50 + SALIDA_A],
  ],
}
const eje: [number, number][] = [
  [100, 50],
  [110, 50],
]
const c = disponerChichimequillas(eje)
const abierto = disponerChichimequillas(eje, (id) => calzadas[id] ?? [])

it('son seis torres en una línea: dos chicas en las puntas y cuatro altas, la cuarta más metida', () => {
  expect(TORRES.length).toBe(6)
  expect(TORRES.map((x) => x.alto)).toEqual([7.5, 14, 14, 14, 14, 7.5])
  const orden = TORRES.map((x) => x.t)
  expect([...orden].sort((a, b) => a - b)).toEqual(orden)
  const cuarta = TORRES[3] as (typeof TORRES)[number]
  expect(sDeLinea(cuarta.t) - cuarta.s).toBeGreaterThan(6)
  for (const i of [1, 2, 4, 5]) {
    const x = TORRES[i] as (typeof TORRES)[number]
    expect(Math.abs(x.s - sDeLinea(x.t))).toBeLessThan(0.1)
  }
})

it('el conjunto mide menos de 48 m de torre a torre, no 63', () => {
  const primera = TORRES[0] as (typeof TORRES)[number]
  const ultima = TORRES[5] as (typeof TORRES)[number]
  expect(ultima.t + ultima.radio - (primera.t - primera.radio)).toBeLessThan(48)
})

it('cada torre alta cae entre dos carriles sin pisar ninguno', () => {
  const carriles = [ENTRADA_A, ENTRADA_B, SALIDA_A, SALIDA_B]
  const ancho = 3.6
  for (const i of [1, 2, 3, 4]) {
    const x = TORRES[i] as (typeof TORRES)[number]
    for (const t of carriles)
      expect(
        Math.abs(x.t - t) - x.radio - ancho / 2,
        `torre ${i + 1} contra el carril ${t}`,
      ).toBeGreaterThanOrEqual(-0.01)
  }
})

it('cada torre tiene su núcleo, sus piedras y sus bandas', () => {
  const piedras = (c.elevadas ?? []).filter((e) => e.tipo.startsWith('roca'))
  expect(piedras.length).toBeGreaterThan(TORRES.length * 30)
})

it('el techo va de la torre 3 a la 5, deja paso a un camión y la torre 4 lo toca solo por su borde de afuera', () => {
  expect(TECHO.base).toBeGreaterThanOrEqual(4)
  const tres = TORRES[2] as (typeof TORRES)[number]
  const cuatro = TORRES[3] as (typeof TORRES)[number]
  const cinco = TORRES[4] as (typeof TORRES)[number]
  // Toca a la 3 y a la 5 por dentro de su radio, sin pasarlas.
  expect(TECHO.t[0] - tres.t).toBeLessThan(tres.radio)
  expect(cinco.t - TECHO.t[1]).toBeLessThan(cinco.radio)
  const oeste = sDeLinea(cuatro.t) - TECHO.fondo
  // La cara de adentro de la torre queda a lo más 0,5 m dentro del techo; su centro, fuera.
  expect(cuatro.s + cuatro.radio).toBeGreaterThan(oeste)
  expect(cuatro.s + cuatro.radio - oeste).toBeLessThan(0.5)
  expect(cuatro.s).toBeLessThan(oeste)
})

it('hay una pluma por carril de autos (4) y dos banquetas; cada pieza es un anillo cerrado', () => {
  const plumas = CAJAS_DE_CHICHIMEQUILLAS.filter((e) => e.tipo === 'coral' && e.base === 1)
  expect(plumas.length).toBeGreaterThanOrEqual(4 * 3)
  expect(c.andadores.length).toBe(2)
  for (const e of c.elevadas ?? []) {
    expect(e.anillo[0]).toEqual(e.anillo.at(-1))
    expect(e.height).toBeGreaterThan(e.base)
  }
})

it('sin calzadas no suma carriles; con ellas, uno a la de entrada, uno a la de salida y dos retornos', () => {
  expect(c.carriles).toEqual([])
  expect(abierto.carriles?.map((r) => r.nuevas.length)).toEqual([1, 1, 2])
})

type Linea = readonly (readonly number[])[]
const carrilB = (abierto.carriles?.[0]?.nuevas[0] ?? []) as Linea
const salidaB = (abierto.carriles?.[1]?.nuevas[0] ?? []) as Linea
const x = (l: Linea, i: number): number => l.at(i)?.[0] ?? Number.NaN
const y = (l: Linea, i: number): number => l.at(i)?.[1] ?? Number.NaN
/** El `t` del carril en la `s` dada: la del punto muestreado más cercano. */
const tCerca = (l: Linea, s: number): number =>
  y(
    l,
    l.reduce(
      (mejor, p, i) => (Math.abs((p[0] ?? 0) - s) < Math.abs(x(l, mejor) - s) ? i : mejor),
      0,
    ),
  )

it('cada carril B sale de la calzada, queda a su t en la caseta y sigue el sentido de la vía', () => {
  // Entrada: de oeste a este, a su t en la caseta (s = 99) y empalmada con la calzada en el extremo oeste.
  expect(x(carrilB, 0)).toBeLessThan(x(carrilB, -1))
  expect(tCerca(carrilB, 99)).toBeCloseTo(50 + ENTRADA_B, 1)
  expect(y(carrilB, 0)).toBeCloseTo(50 + ENTRADA_A + (67 - 40) * (1 / 120), 1)
  // Salida: de este a oeste.
  expect(x(salidaB, 0)).toBeGreaterThan(x(salidaB, -1))
  expect(tCerca(salidaB, 99)).toBeCloseTo(50 + SALIDA_B, 1)
})

it('un carril no se pasa de curva: ninguna pendiente de más de 25 grados', () => {
  for (const l of [carrilB, salidaB])
    for (let i = 1; i < l.length; i++) {
      const grados =
        (Math.atan2(Math.abs(y(l, i) - y(l, i - 1)), Math.abs(x(l, i) - x(l, i - 1))) * 180) /
        Math.PI
      expect(grados).toBeLessThan(25)
    }
})

it('los dos retornos son iguales en espejo y quedan lejos de las torres', () => {
  // Con calzadas rectas y paralelas, para que la pendiente de las de la prueba anterior no cuente.
  const planas = disponerChichimequillas(eje, (id) =>
    id === VIAS.entra
      ? [
          [20, 50 + ENTRADA_A],
          [180, 50 + ENTRADA_A],
        ]
      : [
          [180, 50 + SALIDA_A],
          [20, 50 + SALIDA_A],
        ],
  )
  const [oeste, este] = (planas.carriles?.[2]?.nuevas ?? []) as unknown as [Linea, Linea]
  // Espejo respecto a la mitad de la caseta (s = 100 - 2): la s se refleja y la t es la misma, salvo la pendiente.
  expect(oeste.length).toBe(este.length)
  for (let i = 0; i < oeste.length; i++) {
    expect(x(oeste, i) + x(este, i)).toBeCloseTo(2 * (100 - 2), 0)
    expect(Math.abs(y(oeste, i) - y(este, i))).toBeLessThan(0.01)
  }
  // Los dos quedan fuera del tramo donde los carriles B se separan, y más lejos que los enlaces que sustituyen.
  for (const l of [oeste, este]) {
    const cerca = Math.min(...l.map((_, i) => Math.abs(x(l, i) - 100 - -2)))
    expect(cerca).toBeGreaterThan(34)
  }
  // Ninguna torre queda a menos de 25 m de un retorno, y cada uno queda más lejos de la caseta que los enlaces de OpenStreetMap (s = -15 y +34).
  for (const torre of TORRES)
    for (const l of [oeste, este])
      for (let i = 0; i < l.length; i++)
        expect(Math.hypot(x(l, i) - 100 - torre.s, y(l, i) - 50 - torre.t)).toBeGreaterThan(25)
})

it('las banquetas pasan entre torre y carril sin tocar ninguno, en un solo trazo cada una', () => {
  expect(c.andadores.map((a) => a.nombre)).toEqual(['Banqueta del sur', 'Banqueta del norte'])
  for (const a of c.andadores)
    for (const [px, py] of a.linea) {
      for (const torre of TORRES)
        expect(
          Math.hypot((px as number) - 100 - torre.s, (py as number) - 50 - torre.t),
        ).toBeGreaterThan(torre.radio + 0.28 + 0.7)
      for (const t of [ENTRADA_A, ENTRADA_B, SALIDA_A, SALIDA_B])
        if (Math.abs((px as number) - 100 - -2) < 4)
          expect(Math.abs((py as number) - 50 - t)).toBeGreaterThan(1.8 + 0.8 + 1.4 - 0.01)
    }
})
