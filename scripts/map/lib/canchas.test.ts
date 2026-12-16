import * as turf from '@turf/turf'
import { describe, expect, it } from 'vitest'
import { ANCHO_FRANJA_M } from '../../../src/features/map/style/franjas.ts'
import {
  detalleDeEstacionamiento,
  franjasDeCancha,
  lineasDeCancha,
  mejorRumbo,
  piezasDeCancha,
} from './canchas.ts'
import { orientedRectangle } from './geo.ts'
import { juntoASenderos } from './trees.ts'

const cancha = (largo: number, ancho: number) =>
  orientedRectangle([-100.3, 20.68], largo, ancho, 35).coordinates[0] ?? []

describe('rayas de las canchas a ras de suelo', () => {
  it('caben dentro de la cancha, también girada', () => {
    for (const superficie of [
      'futbol',
      'basquetbol',
      'basquetbol-azul',
      'basquetbol-gris',
      'padel',
    ]) {
      const anillo = cancha(40, 22)
      const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
      const lineas = lineasDeCancha(anillo, superficie)
      expect(lineas.length, superficie).toBeGreaterThan(3)
      for (const punto of lineas.flat()) {
        expect(turf.booleanPointInPolygon(punto, area as never), superficie).toBe(true)
      }
    }
  })

  it('el básquetbol cabe también en una cancha de 28 x 15 m, ajustada a su ancho', () => {
    const anillo = cancha(28, 15)
    const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
    for (const punto of lineasDeCancha(anillo, 'basquetbol').flat()) {
      expect(turf.booleanPointInPolygon(punto, area as never)).toBe(true)
    }
  })

  it('un estacionamiento de forma libre lleva cajones solo donde caben', () => {
    const anillo = cancha(60, 40)
    const lote = [
      ...anillo.slice(0, 3),
      [anillo[2]?.[0] ?? 0, (anillo[0]?.[1] ?? 0) + 0.0004],
      anillo[0] ?? [],
    ]
    const lineas = lineasDeCancha(lote as never, 'estacionamiento', 26)
    expect(lineas.length).toBeGreaterThan(10)
    const area = turf.polygon([lote as never])
    for (const punto of lineas.flat()) {
      expect(turf.booleanPointInPolygon(punto, area)).toBe(true)
    }
  })

  it('un estacionamiento lleva islas con mata y una mediana con árboles, todo dentro del lote', () => {
    const anillo = cancha(70, 40)
    const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
    const { islas, arboles, arbustos } = detalleDeEstacionamiento(anillo, 55)
    expect(islas.length).toBeGreaterThanOrEqual(4)
    expect(arboles.length).toBeGreaterThanOrEqual(3)
    expect(arbustos.length).toBeGreaterThanOrEqual(2)
    for (const punto of [...islas.flat(), ...arboles, ...arbustos]) {
      expect(turf.booleanPointInPolygon(punto, area as never)).toBe(true)
    }
  })

  it('un lote donde no cabe una hilera no lleva islas ni árboles', () => {
    expect(detalleDeEstacionamiento(cancha(8, 6), 55)).toEqual({
      islas: [],
      arboles: [],
      arbustos: [],
    })
  })

  it('las hileras de un lote siguen su lado largo, sea cual sea su giro', () => {
    const anillo = cancha(70, 24)
    // El lado largo corre a 55 grados desde el este (rumbo 35 desde el norte); las hileras pueden ir a lo largo o de través.
    const resto = Math.abs(mejorRumbo(anillo) - 55) % 90
    expect(Math.min(resto, 90 - resto)).toBeLessThanOrEqual(6)
  })

  it('una franja de estacionamiento sin rumbo lleva una sola hilera, un cajón cada 2,6 m', () => {
    const anillo = cancha(26.5, 5)
    const lineas = lineasDeCancha(anillo, 'estacionamiento')
    expect(lineas).toHaveLength(11)
    const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
    for (const punto of lineas.flat()) {
      expect(turf.booleanPointInPolygon(punto, area as never)).toBe(true)
    }
  })

  it('una mesa lleva solo su borde y la red', () => {
    expect(lineasDeCancha(cancha(3.4, 2), 'mesa')).toHaveLength(2)
  })

  it('no raya lo que no es un rectángulo ni las superficies lisas', () => {
    expect(lineasDeCancha(cancha(40, 22), 'arena')).toEqual([])
    expect(lineasDeCancha(cancha(40, 22), undefined)).toEqual([])
    const triangulo = [...cancha(40, 22).slice(0, 3), cancha(40, 22)[0] ?? []]
    expect(lineasDeCancha(triangulo, 'futbol')).toEqual([])
  })
})

describe('franjas de corte del pasto', () => {
  it('son de fútbol, caben dentro de la cancha girada y dejan libres las dos puntas', () => {
    const anillo = cancha(100, 64)
    const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
    const franjas = franjasDeCancha(anillo, 'futbol')
    expect(franjas.length).toBeGreaterThanOrEqual(8)
    for (const punto of franjas.flat())
      expect(turf.booleanPointInPolygon(punto, area as never)).toBe(true)
    // Cada franja es de ANCHO_FRANJA_M y entre dos hay otro tanto de pasto sin franja.
    const centros = franjas.map(([a, b]) => turf.midpoint(a as never, b as never))
    const paso = turf.distance(centros[0] as never, centros[1] as never, { units: 'meters' })
    expect(paso).toBeCloseTo(2 * ANCHO_FRANJA_M, 0)
  })

  it('otras superficies y formas que no son un rectángulo no llevan franjas', () => {
    expect(franjasDeCancha(cancha(40, 22), 'padel')).toEqual([])
    expect(franjasDeCancha(cancha(40, 22).slice(0, 4), 'futbol')).toEqual([])
  })
})

describe('paredes de cristal, red y porterías', () => {
  const dentro = (anillo: number[][], piezas: ReturnType<typeof piezasDeCancha>) => {
    const area = turf.buffer(turf.polygon([anillo]), 0.2, { units: 'meters' })
    for (const p of piezas)
      for (const punto of p.geometry.coordinates[0] ?? [])
        expect(turf.booleanPointInPolygon(punto, area as never)).toBe(true)
  }

  it('el pádel lleva cristal de 3 m en las testeras, malla hasta 4 m, postes y red, todo dentro de la cancha', () => {
    const anillo = cancha(20, 10)
    const piezas = piezasDeCancha(anillo, 'padel')
    dentro(anillo, piezas)
    const por = (tipo: string) => piezas.filter((p) => p.properties.tipo === tipo)
    expect(por('cristal').length).toBeGreaterThanOrEqual(6)
    expect(Math.max(...por('cristal').map((p) => p.properties.height))).toBe(3)
    expect(Math.max(...por('malla').map((p) => p.properties.height))).toBe(4)
    expect(por('red')).toHaveLength(1)
    expect(por('metal').length).toBeGreaterThanOrEqual(10)
    // Las alturas son consistentes: ninguna pieza flota con la base sobre su tope.
    for (const p of piezas) expect(p.properties.base).toBeLessThan(p.properties.height)
  })

  it('el fútbol lleva dos porterías de 2,44 m y dentro de la cancha, también en una chica', () => {
    for (const [largo, ancho] of [
      [100, 64],
      [30, 16],
    ] as const) {
      const anillo = cancha(largo, ancho)
      const piezas = piezasDeCancha(anillo, 'futbol')
      dentro(anillo, piezas)
      expect(piezas.filter((p) => p.properties.tipo === 'porteria')).toHaveLength(6)
      expect(piezas.filter((p) => p.properties.tipo === 'malla')).toHaveLength(8)
      expect(Math.max(...piezas.map((p) => p.properties.height))).toBe(2.44)
    }
  })

  it('el básquetbol lleva dos tableros con su aro, dentro de la cancha', () => {
    const anillo = cancha(28, 15)
    const piezas = piezasDeCancha(anillo, 'basquetbol-azul')
    dentro(anillo, piezas)
    expect(piezas.filter((p) => p.properties.tipo === 'porteria')).toHaveLength(2)
    expect(piezas.filter((p) => p.properties.tipo === 'naranja')).toHaveLength(2)
  })

  it('otras superficies y formas que no son un rectángulo no llevan piezas', () => {
    expect(piezasDeCancha(cancha(28, 15), 'pickleball')).toEqual([])
    expect(piezasDeCancha(cancha(20, 10).slice(0, 4), 'padel')).toEqual([])
  })
})

describe('árboles junto a los andadores', () => {
  it('van alternando de lado, a la distancia pedida', () => {
    const sendero = turf.lineString([
      [-100.3, 20.68],
      [-100.299, 20.68],
    ])
    const sitios = juntoASenderos([sendero], 20, 6)
    expect(sitios.length).toBe(5)
    for (const sitio of sitios) {
      expect(turf.pointToLineDistance(sitio, sendero, { units: 'meters' })).toBeCloseTo(6, 0)
    }
    expect(Math.sign((sitios[0]?.[1] ?? 0) - 20.68)).toBe(-Math.sign((sitios[1]?.[1] ?? 0) - 20.68))
  })
})

describe('cancha de pickleball', () => {
  it('lleva contorno, la red, las dos zonas de no volea y las dos líneas de saque', () => {
    const anillo = [
      [-100, 20.6],
      [-99.99987, 20.6],
      [-99.99987, 20.60006],
      [-100, 20.60006],
      [-100, 20.6],
    ]
    expect(lineasDeCancha(anillo, 'pickleball')).toHaveLength(6)
  })
})
