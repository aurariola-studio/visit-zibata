import { describe, expect, it } from 'vitest'
import { arrima, banquetas, type Calle, type Entrada } from './banquetas.ts'

// Calles inventadas alrededor de un origen, en metros.
const X = 111_320 * Math.cos((20.676 * Math.PI) / 180)
const p = (x: number, y: number): [number, number] => [-100.33 + x / X, 20.67 + y / 110_700]
const metros = ([lng, lat]: [number, number]): [number, number] => [
  (lng + 100.33) * X,
  (lat - 20.67) * 110_700,
]
const avenida: Calle = { clase: 'tertiary', oneway: true, lineas: [[p(0, 0), p(400, 0)]] }
const vuelta: Calle = { clase: 'tertiary', oneway: true, lineas: [[p(400, 16), p(0, 16)]] }
const lateral: Calle = { clase: 'street', lineas: [[p(100, -60), p(100, 0)]] }
const con = (extra: Partial<Entrada> & Pick<Entrada, 'calles'>) =>
  banquetas({ andadores: [], dentro: () => true, ...extra })

describe('banquetas', () => {
  it('una avenida de un sentido la lleva por fuera y cruza con cebra la calle lateral', () => {
    const { aceras, cebras } = con({ calles: [avenida, lateral] })
    for (const [, y] of aceras.flat().map(metros)) expect(y).toBeCloseTo(-6, 1)
    // Sigue por debajo de la calle lateral, sin cortarse, con un solo paso y las rayas de una calle de barrio.
    expect(aceras).toHaveLength(1)
    expect(cebras).toHaveLength(3)
  })

  it('dos calles casi juntas no dejan dos banquetas encimadas, y los tramos seguidos se unen', () => {
    const doble = con({ calles: [avenida, { ...avenida, lineas: [[p(0, -1), p(400, -1)]] }] })
    expect(doble.aceras).toHaveLength(1)
    const partida = con({
      calles: [
        { ...avenida, lineas: [[p(0, 0), p(100, 0)]] },
        { ...avenida, lineas: [[p(100, 0), p(200, 0)]] },
      ],
    })
    const [a, b] = partida.aceras.map((c) => c.map(metros))
    expect(Math.min(...(b ?? []).map(([x]) => x))).toBeCloseTo(
      Math.max(...(a ?? []).map(([x]) => x)),
      0,
    )
  })

  it('entre dos calles laterales casi juntas la banqueta de la cuadra se queda, de paso a paso', () => {
    const otra: Calle = { clase: 'street', lineas: [[p(116, -60), p(116, 0)]] }
    const { aceras, cebras } = con({ calles: [avenida, lateral, otra] })
    expect(cebras).toHaveLength(6)
    expect(aceras).toHaveLength(1)
  })

  it('el paso de un andador que llega a la avenida se une del otro lado con su banqueta', () => {
    const andador = [p(200, 30), p(200, 0)]
    const { aceras, cebras } = con({ calles: [avenida], andadores: [andador] })
    expect(cebras.length).toBeGreaterThan(0)
    const union = aceras
      .map((c) => c.map(metros))
      .find((c) => c.length === 2 && c.every(([x]) => Math.abs(x - 200) < 0.5))
    expect(union?.map(([, y]) => Math.round(y))).toEqual([0, -6])
  })

  it('no pinta un paso que del otro lado no llega a nada', () => {
    const sola: Calle = { clase: 'street', lineas: [[p(0, 0), p(400, 0)]] }
    const { cebras } = con({ calles: [sola], andadores: [[p(200, 30), p(200, 0)]] })
    expect(cebras).toHaveLength(0)
  })

  it('en el camellón une los dos pasos que quedan frente a frente', () => {
    const ida: Calle = { ...avenida, oneway: true, lineas: [[p(400, 0), p(0, 0)]] }
    const vuelta: Calle = { ...avenida, oneway: true, lineas: [[p(0, -14), p(400, -14)]] }
    const andadores = [
      [p(200, 30), p(200, -7)],
      [p(200, -7), p(200, -40)],
    ]
    const { aceras } = con({ calles: [ida, vuelta], andadores })
    const enMedio = aceras
      .map((c) => c.map(metros))
      .find((c) => c.length === 2 && c.every(([x]) => Math.abs(x - 200) < 0.5))
    expect(enMedio?.map(([, y]) => Math.round(y)).sort((a, b) => a - b)).toEqual([-14, 0])
  })

  it('no salta hacia la isla de una rotonda', () => {
    const anillo: Calle = { ...lateral, glorieta: true }
    const { aceras } = con({ calles: [avenida, anillo] })
    expect(aceras).toHaveLength(2)
  })

  it('no pasa sobre lo ya modelado', () => {
    const plaza = [p(50, -20), p(90, -20), p(90, -3), p(50, -3), p(50, -20)]
    const { aceras, muebles } = con({ calles: [avenida], solidos: [plaza] })
    const dentro = ([x, y]: [number, number]) => x > 51 && x < 89 && y > -19 && y < -4
    expect(aceras.flat().map(metros).some(dentro)).toBe(false)
    expect(muebles.map((m) => metros(m.sitio)).some(dentro)).toBe(false)
  })

  it('ningún mueble se monta en la orilla de lo ya modelado', () => {
    const banca = con({ calles: [avenida] }).muebles.find((m) => m.piezas[0]?.[1] === 'concreto')
    const [x, y] = metros(banca?.sitio as [number, number])
    // Un lote que empieza a medio metro del centro de la banca, o sea bajo su extremo.
    const lote = [p(x + 0.5, y - 2), p(x + 6, y - 2), p(x + 6, y + 2), p(x + 0.5, y + 2)]
    const { muebles } = con({
      calles: [avenida],
      solidos: [[...lote, lote[0] as [number, number]]],
    })
    const vertices = muebles.flatMap((m) => m.piezas.flatMap(([anillo]) => anillo.map(metros)))
    expect(vertices.length).toBeGreaterThan(0)
    expect(vertices.filter(([a, b]) => a > x + 0.5 && a < x + 6 && b > y - 2 && b < y + 2)).toEqual(
      [],
    )
  })

  it('un cabo corto que no llega a nada no se dibuja', () => {
    const corta = { ...avenida, lineas: [[p(0, 0), p(20, 0)]] }
    expect(con({ calles: [corta] }).aceras).toHaveLength(0)
  })

  it('el andador que repite la banqueta se quita', () => {
    const { andadores } = con({ calles: [avenida], andadores: [[p(0, -12), p(400, -12)]] })
    expect(andadores).toEqual([[]])
  })

  it('un andador que cruza lleva cebra y uno que se queda antes de la calle no', () => {
    const solo = { ...avenida, lineas: [[p(0, 0), p(200, 0)]] }
    const cruza = con({ calles: [solo], andadores: [[p(50, 20), p(50, -20)]] })
    expect(cruza.cebras).toHaveLength(5)
    const antes = con({ calles: [solo], andadores: [[p(50, 30), p(50, 8)]] })
    expect(antes.cebras).toHaveLength(0)
  })

  it('al cruzar un camellón no queda un trocito suelto en medio', () => {
    const { andadores, cebras } = con({
      calles: [avenida, vuelta],
      andadores: [[p(50, -20), p(50, 36)]],
    })
    const enMedio = andadores.flat(2).filter((q) => {
      const [x, y] = metros(q)
      return Math.abs(x - 50) < 1 && y > 5 && y < 11
    })
    expect(enMedio).toHaveLength(0)
    expect(cebras).toHaveLength(10)
  })

  it('un trocito entre dos calzadas que no sigue a ninguna parte no se dibuja', () => {
    const { andadores } = con({ calles: [avenida, vuelta], andadores: [[p(50, 4), p(50, 12)]] })
    expect(andadores).toEqual([[]])
  })

  it('el anillo de una rotonda no lleva pasos', () => {
    const anillo = { ...avenida, glorieta: true }
    const r = con({ calles: [anillo], andadores: [[p(50, 20), p(50, -20)]] })
    expect(r.cebras).toHaveLength(0)
  })

  it('no repite una cebra puesta a mano', () => {
    expect(con({ calles: [avenida, lateral], puestas: [p(102, -6)] }).cebras).toHaveLength(0)
  })

  it('los muebles quedan fuera del asfalto y el camellón lleva una sola fila de luminarias', () => {
    const { muebles, matas } = con({ calles: [avenida, vuelta] })
    const sitios = muebles.map((m) => metros(m.sitio))
    for (const [, y] of sitios) expect(Math.min(Math.abs(y), Math.abs(y - 16))).toBeGreaterThan(3.4)
    const enMedio = sitios.filter(([, y]) => y > 0 && y < 16).map(([x]) => x)
    expect(enMedio.length).toBeGreaterThan(3)
    for (const x of enMedio) expect(enMedio.filter((o) => Math.abs(o - x) < 15)).toHaveLength(1)
    expect(matas.length).toBeGreaterThan(0)
  })

  it('fuera de Zibatá no hay nada', () => {
    const r = con({ calles: [avenida, lateral], dentro: () => false })
    expect([r.aceras, r.cebras, r.matas, r.muebles]).toEqual([[], [], [], []])
  })
})

describe('arrima', () => {
  const piso = [[p(10, -5), p(20, -5), p(20, 5), p(10, 5), p(10, -5)]]
  const nada = { tapas: [], calles: [], topes: [] }
  const punta = (delante: Partial<Parameters<typeof arrima>[1]>, linea = [p(0, 0), p(8, 0)]) =>
    metros(arrima([linea], { ...nada, ...delante })[0]?.at(-1) as [number, number])

  it('la punta que se queda corta se mete bajo el piso que tiene delante', () => {
    const [x, y] = punta({ tapas: [piso] })
    expect(x).toBeCloseTo(11.5, 1)
    expect(y).toBeCloseTo(0, 1)
  })

  it('llega al eje de una calle, y hasta un cerco sin cruzarlo', () => {
    expect(punta({ calles: [[p(12, -9), p(12, 9)]] })[0]).toBeCloseTo(12, 1)
    const cerco = [p(9.8, -5), p(9.9, -5), p(9.9, 5), p(9.8, 5)]
    expect(punta({ tapas: [piso], topes: [cerco] })[0]).toBeCloseTo(8.4, 1)
  })

  it('la que asoma al otro lado de una calle se corta en su eje, salvo que allá llegue a algo', () => {
    const calle = [p(7, -9), p(7, 9)]
    expect(punta({ calles: [calle] })[0]).toBeCloseTo(7, 1)
    const sigue = [p(8, 0), p(30, 0)]
    const [primera] = arrima([[p(0, 0), p(8, 0)], sigue], { ...nada, calles: [calle] })
    expect(metros(primera?.at(-1) as [number, number])[0]).toBeCloseTo(8, 1)
    // Una cola larga no es una punta que asoma: es un andador que cruza.
    expect(punta({ calles: [[p(2, -9), p(2, 9)]] }, [p(-9, 0), p(8, 0)])[0]).toBeCloseTo(8, 1)
  })

  it('alcanza de lado lo que tiene casi delante', () => {
    const [x, y] = punta({ tapas: [piso] }, [p(0, 6), p(8.5, 6)])
    expect(x).toBeGreaterThan(10)
    expect(y).toBeLessThan(5)
  })

  it('no toca la línea sin nada cerca, ni la punta que ya está dentro', () => {
    const lejos = [p(0, 40), p(8, 40)]
    expect(arrima([lejos], { ...nada, tapas: [piso] })[0]).toBe(lejos)
    const dentro = [p(0, 0), p(12, 0)]
    expect(punta({ tapas: [piso] }, dentro)[0]).toBeCloseTo(12, 1)
  })
})
