import { describe, expect, it } from 'vitest'
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { disponerXentric } from './xentric.ts'
import { seMontan, seMontanPoligonos } from './zuri.ts'

/** Marco (a, b) = (x, y): el ala larga corre a lo largo de x. */
const eje: [Punto, Punto] = [
  [0, 0],
  [10, 0],
]
const conjunto = disponerXentric(eje)
const cuatro = (anillo: readonly Punto[]): Punto[] => anillo.slice(0, 4)

describe('Xentric Anáhuac', () => {
  it('arma las bahías de las alas, tres pabellones, la caseta y dos hileras de pérgolas', () => {
    const bahias = conjunto.edificios.filter((e) => e.modelo === 0)
    const pabellones = conjunto.edificios.filter((e) => e.modelo === 1)
    expect(pabellones).toHaveLength(3)
    expect(conjunto.pergolas).toHaveLength(2)
    expect(conjunto.edificios.filter((e) => e.modelo === 2)).toHaveLength(1)
    expect(bahias).toHaveLength(72)
    // El ala larga del plano son 22 locales entre sus dos brazos más sus dos esquinas.
    expect(bahias.filter((e) => e.nombre.startsWith('Ala larga'))).toHaveLength(27)
  })

  it('ninguna pieza se monta sobre otra', () => {
    const e = conjunto.edificios
    for (const [i, a] of e.entries())
      for (const b of e.slice(i + 1))
        expect(
          seMontan(cuatro(a.anillo), cuatro(b.anillo), -0.3),
          `${a.nombre} y ${b.nombre}`,
        ).toBe(false)
    // Los pabellones del centro son huecos del estacionamiento.
    for (const s of conjunto.suelos)
      for (const x of e)
        if (!(x.modelo === 1 && s.huecos?.length))
          expect(seMontanPoligonos(s.anillo, x.anillo), `${s.nombre} y ${x.nombre}`).toBe(false)
  })

  it('las bahías miran hacia el estacionamiento', () => {
    const centro: Punto = [-10, 20]
    for (const e of conjunto.edificios.filter((x) => x.modelo === 0 && x.ala)) {
      const { frente, mira } = e.ala as NonNullable<typeof e.ala>
      expect(
        (centro[0] - frente[0]) * mira[0] + (centro[1] - frente[1]) * mira[1],
        e.nombre,
      ).toBeGreaterThan(0)
    }
  })

  it('el cuerpo de pabellones y caseta cae dentro de su huella', () => {
    for (const e of conjunto.edificios.filter((x) => x.modelo !== 0)) {
      const { frente, mira } = e.ala as NonNullable<typeof e.ala>
      const q = cuatro(e.anillo)
      const cx = q.reduce((t, p) => t + (p?.[0] ?? 0), 0) / 4
      const cy = q.reduce((t, p) => t + (p?.[1] ?? 0), 0) / 4
      // El cuerpo se extiende al lado contrario de mira desde el frente.
      expect((cx - frente[0]) * mira[0] + (cy - frente[1]) * mira[1], e.nombre).toBeLessThan(0)
    }
  })

  it('el estiramiento de cada modelo cabe en lo que guarda casas.bin', () => {
    // El ancho se guarda entre 0,5 y 1,5 veces el del modelo, y el fondo hasta 2,55 veces.
    for (const e of conjunto.edificios) {
      const ala = e.ala as NonNullable<typeof e.ala>
      // Los modelos 0, 1 y 2 de la zona son los índices 16, 17 y 18 de casas.bin.
      const m = 16 + (e.modelo as number)
      const ancho = ala.largo / (ANCHO_DE_MODELO[m] as number)
      expect(ancho, e.nombre).toBeGreaterThanOrEqual(0.5)
      expect(ancho, e.nombre).toBeLessThanOrEqual(1.5)
      expect(ala.fondo / (FONDO_DE_MODELO[m] as number), e.nombre).toBeLessThanOrEqual(2.55)
    }
  })

  it('cada bahía mide lo que se estira el módulo y el fondo del ala', () => {
    for (const e of conjunto.edificios.filter((x) => x.modelo === 0)) {
      const ala = e.ala as NonNullable<typeof e.ala>
      expect(ala.largo).toBeGreaterThan(4.5)
      expect(ala.largo).toBeLessThan(6)
      expect(ala.fondo).toBeGreaterThanOrEqual(13)
    }
  })

  it('todo el patio es un solo estacionamiento, con sus dos accesos, los pabellones y la salida del poniente como huecos', () => {
    const cajones = conjunto.suelos.filter((s) => s.superficie === 'estacionamiento')
    expect(cajones).toHaveLength(1)
    expect(cajones[0]?.rumbo).toBe(144.5)
    expect(cajones[0]?.accesos).toHaveLength(2)
    // Los dos pabellones del centro y la calle de la salida del poniente.
    expect(cajones[0]?.huecos).toHaveLength(3)
    expect(conjunto.suelos.filter((s) => s.superficie === 'cesped')).toHaveLength(0)
  })

  it('el contorno envuelve todas las piezas', () => {
    const contorno = conjunto.contorno as Punto[]
    for (const p of [...conjunto.edificios, ...conjunto.suelos]) {
      for (const q of p.anillo.slice(0, -1))
        expect(puntoEnPoligono(q[0], q[1], contorno)).toBe(true)
    }
  })

  it('repetir da lo mismo', () => {
    expect(disponerXentric(eje)).toEqual(conjunto)
  })

  it('falla si una calle cruza un ala o pasa pegada a ella', () => {
    expect(() =>
      disponerXentric(eje, [
        [
          [0, -30],
          [0, 0],
        ],
      ]),
    ).toThrow(/calle/)
    expect(() =>
      disponerXentric(eje, [
        [
          [-90, -26.5],
          [70, -26.5],
        ],
      ]),
    ).toThrow(/calle/)
  })

  it('falla si una calle entra en el estacionamiento', () => {
    expect(() =>
      disponerXentric(eje, [
        [
          [-10, 0],
          [-10, 60],
        ],
      ]),
    ).toThrow(/calle/)
  })

  it('falla si una pieza queda a menos de 2 m de un edificio vecino', () => {
    const vecina: Punto[] = [
      [-90, -30],
      [-83.5, -30],
      [-83.5, -24],
      [-90, -24],
      [-90, -30],
    ]
    expect(() => disponerXentric(eje, [], [vecina])).toThrow(/vecino/)
  })
})
