import { describe, expect, it } from 'vitest'
import {
  crearModelos,
  FLOATS_POR_VERTICE,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { acabadoDeCondominio } from './acabado.ts'
import { OPCIONES_POR_OMISION, type Punto } from './casas.ts'
import { RETIRO } from './robles.ts'
import { MEDIA_BANQUETA } from './suelo.ts'

const caja = (x0: number, y0: number, x1: number, y1: number): Punto[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
]
const CALLE: Punto[] = [
  [0, 0],
  [80, 0],
]

describe('acabado de condominio', () => {
  // Una calle por y = 0 que entra y sale del lote, con casas al norte y jardín abierto al sur.
  const { guarniciones, elevadas, losas } = acabadoDeCondominio({
    lote: caja(0, -20, 80, 20),
    banqueta: [[caja(0, -3.6, 80, 3.6)]],
    jardin: [caja(0, 3.6, 80, 20), caja(0, -20, 80, -3.6)],
    calles: [CALLE],
    suelos: [
      { anillo: caja(20, -18, 40, -8), superficie: 'concreto' },
      { anillo: caja(25, -15, 35, -11), superficie: 'agua' },
      // Un cajón que se mete en la banqueta.
      { anillo: caja(60, -8, 70, -2), superficie: 'estacionamiento' },
    ],
    casas: Array.from({ length: 13 }, (_, i) => ({
      frente: [3 + i * 6, 6] as Punto,
      mira: [0, -1] as Punto,
      largo: 6,
    })),
  })
  const centros = elevadas.map(([anillo]) =>
    anillo.slice(0, 4).reduce<Punto>(([x, y], p) => [x + p[0] / 4, y + p[1] / 4], [0, 0]),
  )

  it('pone la guarnición en las orillas de la calle y no sobre el borde del lote, por donde entra', () => {
    for (const linea of guarniciones)
      for (let i = 1; i < linea.length; i++) {
        const [a, b] = [linea[i - 1] as Punto, linea[i] as Punto]
        const sobreElBorde = (x: 0 | 1, v: number) => a[x] === v && b[x] === v
        expect(sobreElBorde(0, 0) || sobreElBorde(0, 80), `${a} ${b}`).toBe(false)
      }
    const norte = guarniciones
      .flatMap((l) => l.slice(1).map((b, i) => [l[i] as Punto, b] as const))
      .filter(([a, b]) => a[1] === 3.6 && b[1] === 3.6)
      .reduce((suma, [a, b]) => suma + Math.abs(b[0] - a[0]), 0)
    expect(norte).toBeCloseTo(80)
  })

  it('las losas no pisan cajones ni la alberca', () => {
    const [banqueta, ...terraza] = losas
    // La banqueta llega a y = -2 frente al cajón, no hasta su orilla.
    const enElCajon = banqueta?.anillos[0]?.filter(([x, y]) => x > 60 && x < 70 && y < -2)
    expect(enElCajon).toEqual([])
    expect(banqueta?.anillos[0]?.some(([x, y]) => x === 60 && y === -2)).toBe(true)
    // La terraza: contorno y el hueco de la alberca.
    expect(terraza).toHaveLength(1)
    expect(terraza[0]?.anillos).toHaveLength(2)
  })

  it('amuebla el jardín por fuera de la banqueta y nada frente a las casas', () => {
    expect(centros.length).toBeGreaterThan(5)
    for (const [x, y] of centros) {
      expect(y, `(${x}, ${y})`).toBeLessThan(-2)
      expect(y, `(${x}, ${y})`).toBeGreaterThan(-9)
    }
  })

  it('no pone guarnición donde un pavimento de coches llega a la banqueta', () => {
    const con = acabadoDeCondominio({
      lote: caja(0, -20, 80, 20),
      banqueta: [[caja(0, -3.6, 80, 3.6)]],
      jardin: [],
      calles: [CALLE],
      casas: [],
      suelos: [{ anillo: caja(30, 1, 50, 12), superficie: 'asfalto' }],
    })
    const cruzan = con.guarniciones
      .flatMap((l) => l.slice(1).map((b, i) => [l[i] as Punto, b] as const))
      .filter(([a, b]) => (a[0] + b[0]) / 2 > 30.5 && (a[0] + b[0]) / 2 < 49.5 && a[1] > 0)
    expect(cruzan).toEqual([])
  })

  it('las losas van a escuadra con su calle, y una zona con dos retículas lleva las dos', () => {
    const rumbo = (grados: number, desde: Punto): Punto[] => {
      const r = (grados * Math.PI) / 180
      return [desde, [desde[0] + 60 * Math.cos(r), desde[1] + 60 * Math.sin(r)]]
    }
    const dos = acabadoDeCondominio({
      lote: caja(-100, -100, 200, 100),
      banqueta: [[caja(-4, -4, 64, 60)], [caja(96, -4, 162, 60)]],
      jardin: [],
      calles: [rumbo(20, [0, 0]), rumbo(52, [100, 0])],
      casas: [],
      suelos: [],
    })
    expect(new Set(dos.losas.map((l) => l.giro))).toEqual(new Set([20, 50]))
  })

  it('ningún jardín delantero llega a la banqueta de su condominio', () => {
    const modelos = crearModelos()
    // Modelos, del eje al frente de la casa, y cuánto estira la disposición su fondo.
    const condominios = [
      { modelos: [0, 1, 2], retiro: OPCIONES_POR_OMISION.retiro, escala: 1.125 },
      { modelos: [13, 14], retiro: 6.5, escala: 1.1 },
      { modelos: [6, 7, 8, 9], retiro: RETIRO, escala: 1 },
    ]
    for (const c of condominios)
      for (const m of c.modelos) {
        const datos = modelos[m]?.datos ?? new Float32Array()
        let frente = 0
        for (let i = 0; i < datos.length; i += FLOATS_POR_VERTICE)
          if ((datos[i + 2] as number) < 0.2) frente = Math.min(frente, datos[i + 1] as number)
        expect(frente, `modelo ${m}`).toBeLessThan(0)
        expect(-frente * c.escala, `modelo ${m}`).toBeLessThanOrEqual(
          c.retiro - MEDIA_BANQUETA + 0.01,
        )
      }
  })
})
