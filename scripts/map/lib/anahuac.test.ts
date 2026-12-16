import * as turf from '@turf/turf'
import type { MultiPolygon, Polygon } from 'geojson'
import { describe, expect, it } from 'vitest'
import { conBanqueta, disponerAnahuac, FIJOS, PERIMETRO, PUERTAS, sinHuecos } from './anahuac.ts'
import { bardaAlrededor } from './barda.ts'
import type { Punto } from './casas.ts'

/** Área plana en m²: turf.area es geodésica y aquí las coordenadas son metros. */
const area = (anillo: readonly Punto[]): number =>
  Math.abs(
    anillo.reduce((s, [x, y], i) => {
      const [x1, y1] = anillo[(i + 1) % anillo.length] as Punto
      return s + x * y1 - x1 * y
    }, 0) / 2,
  )

describe('Universidad Anáhuac', () => {
  // La retícula del campus, girada 35°, como en conjuntos.json.
  const c = disponerAnahuac([
    [1150, -550],
    [1231.9, -607.4],
  ])

  it('lo que queda alrededor de un hueco sale en anillos sin huecos y con la misma área', () => {
    const marco: Punto[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]
    const hueco: Punto[] = [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
    ]
    const partes = sinHuecos(marco, [hueco])
    expect(partes).toHaveLength(2)
    expect(partes.reduce((s, p) => s + area(p), 0)).toBeCloseTo(96)
  })

  it('ningún pavimento queda debajo de un pasto: el mapa lo volvería a pintar encima', () => {
    const esPasto = (s: string) => s === 'cesped' || s === 'futbol'
    for (const [i, pavimento] of c.suelos.entries()) {
      if (esPasto(pavimento.superficie) || pavimento.superficie === 'estacionamiento') continue
      for (const pasto of c.suelos.slice(i + 1).filter((s) => esPasto(s.superficie))) {
        const cruce = turf.intersect(
          turf.featureCollection<Polygon | MultiPolygon>([
            turf.polygon([pavimento.anillo]),
            turf.polygon([pasto.anillo]),
          ]),
        )
        const g = cruce?.geometry
        const anillos = !g
          ? []
          : g.type === 'Polygon'
            ? [g.coordinates[0]]
            : g.coordinates.map((p) => p[0])
        const encimado = anillos.reduce((s, a) => s + area((a as Punto[]).slice(0, -1)), 0)
        expect(encimado, `${pavimento.nombre} bajo ${pasto.nombre}`).toBeLessThan(1)
      }
    }
  })

  const esObra = (nombre: string): boolean => /obra|Grúa/.test(nombre)

  it('la obra del poniente tiene su estructura, una grúa y tres contenedores, con los modelos de las otras obras', () => {
    const obra = c.edificios.filter((e) => esObra(e.nombre))
    expect(obra.map((e) => e.modelo)).toEqual([...Array(8).fill(12), 10, 11, 11, 11])
  })

  it('la capilla y los edificios A, B, C, IDEA, Liderazgo, el ABI, el estacionamiento, el polideportivo y los baños tienen modelo, cada uno con su frente', () => {
    const conModelo = c.edificios.filter((e) => e.ala && !esObra(e.nombre))
    expect(conModelo.map((e) => e.nombre)).toEqual([
      'Capilla Universitaria',
      'Edificio A',
      'Edificio B',
      'Edificio C',
      'Edificio IDEA',
      'Liderazgo',
      'Edificio ABI',
      'Estacionamiento techado',
      'Polideportivo',
      'Baños de las canchas',
    ])
    // La capilla y el A miran a -a, el eje de la retícula al revés; el B mira a -b, al sur, y el C, el IDEA y Liderazgo a +b, al norte.
    const miras = [
      [-0.819, 0.574],
      [-0.819, 0.574],
      [-0.574, -0.819],
      [0.574, 0.819],
      [0.574, 0.819],
      [0.574, 0.819],
      [-0.574, -0.819],
      [0.574, 0.819],
      [0, 1],
      [0, -1],
    ]
    for (const [i, e] of conModelo.entries()) {
      expect(e.ala?.mira[0], e.nombre).toBeCloseTo(miras[i]?.[0] as number, 2)
      expect(e.ala?.mira[1], e.nombre).toBeCloseTo(miras[i]?.[1] as number, 2)
    }
    const sinModelo = c.edificios.filter(
      (e) => !e.ala && !['Edificio A', 'Edificio C', 'Edificio IDEA'].includes(e.nombre),
    )
    expect(sinModelo).toEqual([])
  })

  it('las canchas: dos de pádel de 10 x 20 m y ninguna de tenis', () => {
    const padel = c.suelos.filter((s) => s.superficie === 'padel')
    expect(padel.map((s) => Math.round(area(s.anillo.slice(0, 4))))).toEqual([200, 200])
    expect(c.suelos.some((s) => /tenis/i.test(s.nombre))).toBe(false)
    // Donde estaban (s -120, t 255 de la pista), hoy hay estacionamiento.
    const g = (-35 * Math.PI) / 180
    const [a, b] = [0.8197 * -120 - 0.5726 * 255, 0.5726 * -120 + 0.8197 * 255]
    const sitio = [
      1150 + a * Math.cos(g) - b * Math.sin(g),
      -550 + a * Math.sin(g) + b * Math.cos(g),
    ]
    expect(
      c.suelos.some(
        (s) =>
          s.superficie === 'estacionamiento' &&
          turf.booleanPointInPolygon(sitio, turf.polygon([s.anillo])),
      ),
    ).toBe(true)
  })

  it('el suelo es un solo rompecabezas: no queda terreno al descubierto ni se rellena con banqueta suelta', () => {
    const forma = (anillo: readonly Punto[]) =>
      // A centímetros: con los decimales completos la librería de recortes no cierra algunos anillos.
      turf.polygon([
        [...anillo, anillo[0] as Punto].map((p) => p.map((v) => Math.round(v * 100) / 100)),
      ])
    const contorno = c.contorno as Punto[]
    const resto = turf.difference(
      turf.featureCollection<Polygon | MultiPolygon>([
        forma(contorno),
        ...c.suelos.map((s) => forma(s.anillo)),
        ...c.edificios.map((e) => forma(e.anillo.slice(0, -1))),
      ]),
    )
    const g = resto?.geometry
    const poligonos = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    const descubierto = poligonos
      .flatMap((anillos) => anillos.map((a, i) => (i ? -1 : 1) * area((a as Punto[]).slice(0, -1))))
      .reduce((s, x) => s + x, 0)
    expect(descubierto / area(contorno)).toBeLessThan(0.01)
    // Lo peatonal que no es andador ni explanada es lo que sobra entre las piezas: si crece, algún estacionamiento o
    // jardín quedó suelto.
    const peatonal = c.suelos.filter((s) => s.nombre.startsWith('Peatonal'))
    const trazado = FIJOS.filter(([, , s]) => s === 'concreto').reduce((s, [, f]) => s + area(f), 0)
    const sobrante = peatonal.reduce((s, x) => s + area(x.anillo.slice(0, -1)), 0) - trazado
    expect(sobrante / area(contorno)).toBeLessThan(0.1)
  })

  it.each([
    ['A', 140, 135],
    ['C', 161.5, 34.5],
  ])('el patio del Edificio %s queda sin techo', (_, a, b) => {
    // El centro del patio, de (a, b) a metros del mundo.
    const g = (-35 * Math.PI) / 180
    const centro = [
      1150 + a * Math.cos(g) - b * Math.sin(g),
      -550 + a * Math.sin(g) + b * Math.cos(g),
    ]
    for (const e of c.edificios)
      expect(turf.booleanPointInPolygon(centro, turf.polygon([e.anillo])), e.nombre).toBe(false)
  })

  // En (a, b) se leen mejor las dos pruebas de conexión: el eje es el del marco.
  const plano = disponerAnahuac([
    [0, 0],
    [100, 0],
  ])
  const dentro = ([a, b]: Punto, anillo: readonly Punto[]): boolean =>
    turf.booleanPointInPolygon([a, b], turf.polygon([anillo as Punto[]]))
  const aBorde = ([x, y]: Punto, anillo: readonly Punto[]): number =>
    Math.min(
      ...anillo.slice(1).map(([x1, y1], i) => {
        const [x0, y0] = anillo[i] as Punto
        const [dx, dy] = [x1 - x0, y1 - y0]
        const t = Math.max(
          0,
          Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)),
        )
        return Math.hypot(x - x0 - t * dx, y - y0 - t * dy)
      }),
    )

  it('los coches llegan a todos los estacionamientos: calles y lotes forman un solo circuito', () => {
    const piezas = plano.suelos.filter((x) => ['asfalto', 'estacionamiento'].includes(x.superficie))
    // Metros de borde de `a` pegados a `b`; con 5 o más, se pasa en coche de una a otra.
    const compartido = (a: readonly Punto[], b: readonly Punto[]): number =>
      a.slice(1).reduce((total, [x1, y1], i) => {
        const [x0, y0] = a[i] as Punto
        const largo = Math.hypot(x1 - x0, y1 - y0)
        let metros = 0
        for (let d = 0.5; d < largo; d += 1) {
          const q: Punto = [x0 + ((x1 - x0) * d) / largo, y0 + ((y1 - y0) * d) / largo]
          if (aBorde(q, b) < 0.6 || dentro(q, b)) metros++
        }
        return total + metros
      }, 0)
    const alcanzadas = new Set([0])
    for (const i of alcanzadas)
      for (const [j, otra] of piezas.entries())
        if (compartido(piezas[i]?.anillo ?? [], otra.anillo) >= 5) alcanzadas.add(j)
    expect(piezas.filter((_, i) => !alcanzadas.has(i)).map((x) => x.nombre)).toEqual([])
  })

  it('ningún andador muere dentro de un jardín', () => {
    const sueltas: string[] = []
    for (const [nombre, esquinas] of FIJOS) {
      if (!/^(Andador|Paso)/.test(nombre) || esquinas.length !== 4) continue
      const lado = esquinas.map(([x, y], i) => {
        const [x1, y1] = esquinas[(i + 1) % 4] as Punto
        return Math.hypot(x1 - x, y1 - y)
      })
      const centro = esquinas.reduce<[number, number]>(
        ([x, y], p) => [x + p[0] / 4, y + p[1] / 4],
        [0, 0],
      )
      // Las dos puntas son los lados cortos: justo después de cada una tiene que haber por dónde seguir.
      const cortos =
        (lado[0] ?? 0) + (lado[2] ?? 0) < (lado[1] ?? 0) + (lado[3] ?? 0) ? [0, 2] : [1, 3]
      for (const i of cortos) {
        const [p, q] = [esquinas[i] as Punto, esquinas[(i + 1) % 4] as Punto]
        const medio: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
        const l = Math.hypot(medio[0] - centro[0], medio[1] - centro[1])
        const punta: Punto = [
          medio[0] + ((medio[0] - centro[0]) / l) * 0.8,
          medio[1] + ((medio[1] - centro[1]) / l) * 0.8,
        ]
        const hay = plano.suelos.filter((x) => dentro(punta, x.anillo))
        const firme =
          hay.some((x) => !['cesped', 'futbol'].includes(x.superficie)) ||
          plano.edificios.some((e) => dentro(punta, e.anillo))
        if (!firme && hay.length) sueltas.push(`${nombre} (${punta.map(Math.round).join(', ')})`)
      }
    }
    expect(sueltas).toEqual([])
  })

  it('ninguna pieza de pavimento se monta sobre otra: encimadas se ven como parches', () => {
    const piezas = plano.suelos.filter((x) =>
      ['concreto', 'asfalto', 'grava', 'estacionamiento'].includes(x.superficie),
    )
    const forma = (anillo: readonly Punto[]) =>
      turf.polygon([anillo.map((p) => p.map((v) => Math.round(v * 100) / 100))])
    const encimadas: string[] = []
    for (const [i, una] of piezas.entries())
      for (const otra of piezas.slice(i + 1)) {
        const cruce = turf.intersect(
          turf.featureCollection<Polygon | MultiPolygon>([forma(una.anillo), forma(otra.anillo)]),
        )
        const g = cruce?.geometry
        const poligonos = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates
        const m2 = poligonos.reduce((t, a) => t + area((a[0] as Punto[]).slice(0, -1)), 0)
        if (m2 > 1) encimadas.push(`${una.nombre} / ${otra.nombre}: ${Math.round(m2)}`)
      }
    expect(encimadas).toEqual([])
  })

  it('la banqueta de un edificio no saca picos en las esquinas', () => {
    const octagono = Array.from({ length: 8 }, (_, i): Punto => {
      const t = (i * Math.PI) / 4
      return [20 * Math.cos(t), 20 * Math.sin(t)]
    })
    const lejos = Math.max(
      ...conBanqueta(octagono, 3).flatMap((pieza) => pieza.map(([x, y]) => Math.hypot(x, y))),
    )
    // La esquina de la banqueta queda a 20 + 3 / cos(22.5°) del centro.
    expect(lejos).toBeLessThan(23.3)
  })

  it('el circuito de la orilla une las dos entradas de coches', () => {
    const [circuito, principal, poniente] = [
      'Circuito',
      'Acceso principal',
      'Entrada del poniente',
    ].map((nombre) => plano.suelos.filter((s) => s.nombre.startsWith(nombre)))
    type Pieza = (typeof plano.suelos)[number]
    // Esquinas de una pieza apoyadas en la orilla de la otra: con dos, comparten un tramo.
    const apoyadas = (a: Pieza, b: Pieza) =>
      a.anillo.slice(0, -1).filter((p) => aBorde(p, b.anillo) < 0.1).length
    const toca = (a: Pieza) => (circuito ?? []).some((c) => apoyadas(a, c) + apoyadas(c, a) >= 2)
    expect((principal ?? []).some(toca)).toBe(true)
    expect((poniente ?? []).some(toca)).toBe(true)
  })

  const peatonal = plano.suelos.filter((s) => s.nombre.startsWith('Peatonal'))
  const enPeatonal = (p: Punto) => peatonal.some((s) => dentro(p, s.anillo))

  it('la guarnición va solo por la orilla de lo peatonal, sin rayas por en medio', () => {
    expect(peatonal.every((s) => s.losas)).toBe(true)
    let enMedio = 0
    for (const linea of plano.guarniciones ?? [])
      for (let i = 1; i < linea.length; i++) {
        const [[x0, y0], [x1, y1]] = [linea[i - 1] as Punto, linea[i] as Punto]
        const largo = Math.hypot(x1 - x0, y1 - y0)
        if (largo < 1) continue
        const lado = (k: number): Punto => [
          (x0 + x1) / 2 - ((y1 - y0) / largo) * k,
          (y0 + y1) / 2 + ((x1 - x0) / largo) * k,
        ]
        if (enPeatonal(lado(0.3)) && enPeatonal(lado(-0.3))) enMedio++
      }
    expect((plano.guarniciones ?? []).length).toBeGreaterThan(5)
    expect(enMedio).toBe(0)
  })

  it('las jardineras y las bancas van sobre lo peatonal, lejos de las puertas y sin pegarse a los muros', () => {
    const muebles = (plano.elevadas ?? []).filter((e) =>
      ['mata', 'madera', 'farol'].includes(e.tipo),
    )
    expect(muebles.length).toBeGreaterThan(40)
    const puertas = plano.edificios.flatMap((e) => (e.ala ? [e.ala.frente] : []))
    expect(puertas.length).toBeGreaterThan(5)
    // Los pies de escalera (este plano no va girado, así que van en (a, b)): el frente del C, Liderazgo y el
    // polideportivo.
    const escaleras = [
      [
        [136, 56],
        [190, 56],
        [190, 66],
        [136, 66],
      ],
      [
        [96, 86],
        [108, 86],
        [108, 100],
        [96, 100],
      ],
      FIJOS.find(([n]) => n === 'Explanada del polideportivo')?.[1] ?? [],
    ].map((anillo) => [...(anillo as Punto[]), (anillo as Punto[])[0] as Punto])
    for (const mueble of muebles) {
      const [x, y] = mueble.anillo
        .slice(0, 4)
        .reduce<[number, number]>(([a, b], p) => [a + p[0] / 4, b + p[1] / 4], [0, 0])
      const donde = `(${Math.round(x)}, ${Math.round(y)})`
      expect(
        escaleras.some((e) => dentro([x, y], e)),
        `al pie de una escalera ${donde}`,
      ).toBe(false)
      expect(enPeatonal([x, y]), donde).toBe(true)
      expect(Math.min(...puertas.map(([a, b]) => Math.hypot(x - a, y - b))), donde).toBeGreaterThan(
        6,
      )
      expect(
        Math.min(...plano.edificios.map((e) => aBorde([x, y], e.anillo))),
        donde,
      ).toBeGreaterThan(1.5)
    }
  })
})

describe('La barda del perímetro', () => {
  it('se abre en las entradas: ningún tramo cruza el acceso principal, el del poniente ni la entrada peatonal', () => {
    const { tramos } = bardaAlrededor(PERIMETRO, PUERTAS)
    expect(tramos.length).toBeGreaterThan(20)
    for (const nombre of [
      'Acceso principal',
      'Entrada del poniente',
      'Entrada peatonal',
      'Andador a la avenida',
    ]) {
      const forma = FIJOS.find(([n]) => n === nombre)?.[1] as Punto[]
      expect(forma, nombre).toBeTruthy()
      const poligono = turf.polygon([[...forma, forma[0] as Punto]])
      for (const [a, b] of tramos)
        expect(
          turf.booleanIntersects(turf.lineString([a, b]), poligono),
          `${nombre} ${a} ${b}`,
        ).toBe(false)
    }
  })
})
