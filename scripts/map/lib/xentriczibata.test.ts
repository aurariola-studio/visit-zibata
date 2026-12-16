import { describe, expect, it } from 'vitest'
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponerXentricZibata } from './xentriczibata.ts'

/** Marco (a, b) = (x, y): el frente corre a lo largo de x. */
const eje: [Punto, Punto] = [
  [0, 0],
  [10, 0],
]
const conjunto = disponerXentricZibata(eje)

describe('Xentric Zibatá', () => {
  it('arma dos torres, doce bahías de ala comercial, doce de suites y cuatro brazos', () => {
    const cuenta = (m: number) => conjunto.edificios.filter((e) => e.modelo === m).length
    expect(cuenta(4)).toBe(2)
    // 12 de ala comercial y 5 + 5 de los dos brazos delanteros (la parte baja).
    // Las dos puntas son la misma bahía con la galería cerrada (modelo 5).
    expect(cuenta(1) + cuenta(5)).toBe(22)
    // 12 de suites, 4 + 4 de la parte alta de los brazos delanteros y 2 + 2 de los traseros.
    expect(cuenta(3)).toBe(24)
    expect(conjunto.suelos.filter((s) => s.superficie === 'concreto')).toHaveLength(3)
    expect(conjunto.suelos.filter((s) => s.superficie === 'agua')).toHaveLength(1)
    expect(conjunto.pergolas).toHaveLength(3)
    expect(conjunto.suelos.filter((s) => s.superficie === 'estacionamiento')).toHaveLength(1)
  })

  it('las suites dan la espalda a la plaza: quedan detrás del ala comercial y más altas', () => {
    const suites = conjunto.edificios.filter((e) => e.nombre.startsWith('Suites'))
    const ala = conjunto.edificios.filter((e) => e.nombre.startsWith('Ala comercial'))
    const yDe = (e: (typeof suites)[number]) => e.ala?.frente[1] as number
    expect(Math.min(...suites.map(yDe))).toBeGreaterThan(Math.max(...ala.map(yDe)))
    expect(suites[0]?.altura).toBeGreaterThan(ala[0]?.altura as number)
    for (const e of conjunto.edificios.filter((e) => !e.nombre.startsWith('Brazo')))
      expect(e.ala?.mira).toEqual([0, -1])
  })

  it('los brazos delanteros se miran a través del estacionamiento y los traseros al patio', () => {
    const miraDe = (prefijo: string) =>
      conjunto.edificios.filter((e) => e.nombre.startsWith(prefijo)).map((e) => e.ala?.mira)
    expect(miraDe('Brazo del noroeste')).toEqual(Array(9).fill([1, 0]))
    expect(miraDe('Brazo del sureste')).toEqual(Array(9).fill([-1, 0]))
    expect(miraDe('Brazo trasero del noroeste')).toEqual(Array(2).fill([1, 0]))
    expect(miraDe('Brazo trasero del sureste')).toEqual(Array(2).fill([-1, 0]))
  })

  it('los brazos de cada par son iguales: mismo ancho, mismo largo y las mismas alturas', () => {
    const medidas = (prefijo: string) =>
      conjunto.edificios
        .filter((e) => e.nombre.startsWith(prefijo))
        .map((e) => [e.ala?.largo, e.ala?.fondo, e.altura])
    expect(medidas('Brazo del sureste')).toEqual(medidas('Brazo del noroeste'))
    expect(medidas('Brazo trasero del sureste')).toEqual(medidas('Brazo trasero del noroeste'))
  })

  it('los brazos delanteros llegan casi a la calle y todos terminan en el fondo de la plaza', () => {
    const ys = (prefijo: string) =>
      conjunto.edificios
        .filter((e) => e.nombre.startsWith(prefijo))
        .flatMap((e) => e.anillo.map((p) => p[1]))
    const fondo = Math.max(...ys('Brazo del noroeste'))
    expect(Math.min(...ys('Brazo del noroeste'))).toBeLessThan(-12)
    for (const n of [
      'Brazo del sureste',
      'Brazo trasero del noroeste',
      'Brazo trasero del sureste',
    ])
      expect(Math.max(...ys(n))).toBeCloseTo(fondo, 1)
  })

  it('los brazos traseros empiezan en la espalda de las suites', () => {
    const suites = conjunto.edificios.filter((e) => e.nombre.startsWith('Suites'))
    const espalda = Math.max(...suites.flatMap((e) => e.anillo.map((p) => p[1])))
    const traseros = conjunto.edificios.filter((e) => e.nombre.startsWith('Brazo trasero'))
    expect(Math.min(...traseros.flatMap((e) => e.anillo.map((p) => p[1])))).toBeCloseTo(espalda, 1)
  })

  it('el estacionamiento tiene los tres accesos que marcó el propietario y llega delante de cada brazo', () => {
    const lote = conjunto.suelos.find((s) => s.superficie === 'estacionamiento')
    expect(lote?.accesos).toHaveLength(3)
    const x = (n: string) =>
      conjunto.edificios
        .filter((e) => e.nombre.startsWith(n))
        .flatMap((e) => e.anillo.map((p) => p[0]))
    const [primero, , tercero] = lote?.accesos ?? []
    expect(primero?.[0]).toBeLessThan(Math.max(...x('Brazo del noroeste')))
    expect(tercero?.[0]).toBeGreaterThan(Math.min(...x('Brazo del sureste')))
  })

  it('ninguna pieza se estira más de lo que admite casas.bin (ancho 0,5 a 1,5, fondo hasta 2,55)', () => {
    const indices = [24, 25, 27, 28, 29, 30]
    const modelos = [0, 1, 2, 3, 4, 5]
    for (const e of conjunto.edificios) {
      const i = indices[modelos.indexOf(e.modelo ?? 0)] as number
      const ancho = (e.ala?.largo ?? 0) / (ANCHO_DE_MODELO[i] as number)
      const fondo = (e.ala?.fondo ?? 0) / (FONDO_DE_MODELO[i] as number)
      expect(ancho, e.nombre).toBeGreaterThanOrEqual(0.5)
      expect(ancho, e.nombre).toBeLessThanOrEqual(1.5)
      expect(fondo, e.nombre).toBeLessThanOrEqual(2.55)
    }
  })

  it('solo la punta de cada brazo delantero cierra su galería, con el muro del lado de la calle', () => {
    const puntas = conjunto.edificios.filter((e) => e.modelo === 5)
    expect(puntas.map((e) => e.nombre)).toEqual([
      'Brazo del noroeste 1, tramo 1',
      'Brazo del sureste 1, tramo 1',
    ])
    for (const e of puntas) {
      const { frente, mira, espejo } = e.ala as NonNullable<typeof e.ala>
      // El costado x = 0 del modelo queda en -(mira girada un cuarto); volteado, en el otro.
      const lado = espejo ? 1 : -1
      const muro: [number, number] = [frente[0] - lado * mira[1], frente[1] + lado * mira[0]]
      const vecina = conjunto.edificios.find(
        (x) => x.nombre === e.nombre.replace('tramo 1', 'tramo 2'),
      )
      const otra = vecina?.ala?.frente as [number, number]
      expect(Math.hypot(muro[0] - otra[0], muro[1] - otra[1]), e.nombre).toBeGreaterThan(
        Math.hypot(frente[0] - otra[0], frente[1] - otra[1]),
      )
    }
  })

  it('una calle que cruza una pieza hace fallar el armado', () => {
    expect(() =>
      disponerXentricZibata(eje, [
        [
          [0, 30],
          [100, 30],
        ],
      ]),
    ).toThrow(/calle/)
  })
})
