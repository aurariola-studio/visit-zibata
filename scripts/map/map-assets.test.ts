import { readFileSync } from 'node:fs'
import * as turf from '@turf/turf'
import type { Feature, Polygon, Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { type Especie, FLORA } from '../../src/features/map/realismo/flora.ts'
import { detalleDeEstacionamiento } from './lib/canchas.ts'
import { RADIO_DE_LA_ISLA_M, sitiosDeMacizos, sitiosDeMatorral } from './lib/esculturas.ts'
import { metrosAlCentro, sinEdificio } from './lib/sueltos.ts'

/**
 * El mapa (public/map) se genera aparte del dataset (`npm run map:build`). Si se añade una plaza y no se
 * regenera, aparece en la lista pero en el mapa es un polígono plano sin volumen (Plaza Luna, 2026-09).
 */
const read = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T
const plazas = read<{ plazas: { id: string }[] }>('../../data/commercial/plazas.json')
/** Las plazas que el panel borró a propósito: su huella queda en `redirects.json`. */
const borradas = new Set(
  read<{ redirects: { kind: string; id: string }[] }>(
    '../../data/commercial/redirects.json',
  ).redirects.flatMap((fila) => (fila.kind === 'plaza' ? [fila.id] : [])),
)

describe('mapa generado al día con el dataset', () => {
  const buildings = read<{ features: { properties: { plazaId: string } }[] }>(
    '../../public/map/plaza-buildings.geojson',
  )
  const withVolume = new Set(buildings.features.map((feature) => feature.properties.plazaId))
  // Un conjunto de disposición generada trae sus propios edificios (van con los base) y la plaza no
  // lleva volumen sintético aparte.
  for (const c of read<{ conjuntos: { plazaId?: string }[] }>(
    '../../data/geographic/conjuntos.json',
  ).conjuntos)
    if (c.plazaId) withVolume.add(c.plazaId)

  it('el encuadre de zonas que baja el cliente sale de casas.json y conjuntos.json', () => {
    type Zona = { bbox: number[]; oculto?: true | 'bloques' }
    const bboxes = (zonas: Zona[]): number[][] =>
      zonas.filter((z) => z.oculto !== true).map((z) => z.bbox)
    const esperado = [
      ...bboxes(read<{ zonas: Zona[] }>('../../data/geographic/casas.json').zonas),
      ...bboxes(read<{ conjuntos: Zona[] }>('../../data/geographic/conjuntos.json').conjuntos),
    ]
    expect(read('../../data/geographic/zonas-bbox.json'), 'ejecuta `npm run map:prepare`').toEqual(
      esperado,
    )
  })

  it('cada plaza tiene volumen en el mapa (real o generado)', () => {
    // Un punto de interés no tiene volumen: es un solo negocio, sin contorno.
    const missing = (plazas.plazas as { id: string; tipo?: string }[])
      .filter((plaza) => plaza.tipo !== 'punto' && !withVolume.has(plaza.id))
      .map((p) => p.id)
    expect(missing, 'ejecuta `npm run map:build`').toEqual([])
  })

  it('el mapa no conserva plazas que ya no existen en el dataset', () => {
    // Una plaza borrada desde el panel deja sus edificios horneados hasta el siguiente `map:build`: se
    // dibujan en gris y sin interacción (no se esconden, porque esos edificios no están en los base y
    // quedaría un hueco). Cualquier otro id huérfano sigue siendo un mapa desactualizado.
    const ids = new Set(plazas.plazas.map((plaza) => plaza.id))
    expect([...withVolume].filter((id) => !ids.has(id) && !borradas.has(id))).toEqual([])
  })

  it('cada punto de interés está en el centro de su edificio', () => {
    const base = read<{ features: Feature<Polygon>[] }>(
      '../../data/geographic/raw/edificios-base.geojson',
    )
    const deZona = read<{ features: Feature<Polygon>[] }>(
      '../../public/map/plaza-buildings.geojson',
    )
    type Punto = {
      id: string
      tipo?: string
      clase: string
      categories?: string[]
      active: boolean
      coordinates: { lat: number; lng: number }
    }
    for (const punto of (plazas.plazas as Punto[]).filter(
      // Un parque o un vivero al aire libre no tienen edificio: ver sinEdificio.
      (p) => p.tipo === 'punto' && p.active && !sinEdificio(p),
    )) {
      const metros = metrosAlCentro(
        [punto.coordinates.lng, punto.coordinates.lat],
        [...base.features, ...deZona.features],
      )
      expect(metros, `"${punto.id}" no tiene edificio`).not.toBeNull()
      expect(metros, `"${punto.id}" está lejos del centro de su edificio`).toBeLessThan(3)
    }
  })

  it('cada edificio suelto (volumenes-propios.json) está en los edificios base: teselas, mallas y árboles lo ven', () => {
    const propios = read<{
      sueltos?: { id: string; height: number; anillo: [number, number][] }[]
    }>('../../data/geographic/volumenes-propios.json')
    const base = read<{
      features: { properties: { src: string; height: number }; geometry: Polygon }[]
    }>('../../data/geographic/raw/edificios-base.geojson')
    const propiosEnElMapa = base.features.filter((f) => f.properties.src === 'propio')
    const sueltos = propios.sueltos ?? []
    // Ni uno de menos (se perdería en silencio) ni uno de más (un fantasma de una versión anterior).
    expect(propiosEnElMapa, 'ejecuta `npm run map:build`').toHaveLength(sueltos.length)
    for (const suelto of sueltos) {
      const centro = turf.centroid(turf.polygon([suelto.anillo]))
      const enElMapa = propiosEnElMapa.find((f) => turf.booleanPointInPolygon(centro, f.geometry))
      expect(enElMapa, `"${suelto.id}" no está en edificios-base.geojson`).toBeDefined()
      expect(enElMapa?.properties.height, suelto.id).toBe(suelto.height)
    }
  })

  it('ningún contorno de zona se cruza consigo mismo', () => {
    const zonas = plazas.plazas as { id: string; geometry?: Polygon }[]
    const cruzadas = zonas.flatMap((zona) =>
      zona.geometry && turf.kinks(turf.feature(zona.geometry)).features.length > 0 ? [zona.id] : [],
    )
    expect(cruzadas).toEqual([])
  })

  it('no crecen árboles sobre las calles y canchas dibujadas a mano', () => {
    const propios = read<{
      vias?: { id: string; linea: [number, number][] }[]
      canchas?: {
        id: string
        superficie?: string
        rumbo?: number
        huecos?: [number, number][][]
        accesos?: [number, number][]
        anillo: [number, number][]
      }[]
      pergolas?: { id: string; anillo: [number, number][] }[]
      esculturas?: { id: string; centro: [number, number]; modelo: string }[]
    }>('../../data/geographic/volumenes-propios.json')
    const arboles = read<{ features: { geometry: Polygon; properties: { species?: Especie } }[] }>(
      '../../data/geographic/raw/arboles-base.geojson',
    ).features.map((arbol) =>
      turf.centroid(turf.feature(arbol.geometry), { properties: arbol.properties }),
    )
    // Los jardines de grava llevan su agave. Sin plantas no avisa nada, y ya pasó con el del Edificio B de la Anáhuac.
    const edificioB = turf.point([-100.311256, 20.6801])
    expect(
      arboles.filter(
        (mata) =>
          mata.properties.species === 'maguey' &&
          turf.distance(mata, edificioB, { units: 'meters' }) < 45,
      ).length,
    ).toBeGreaterThan(30)
    for (const via of propios.vias ?? []) {
      const linea = turf.lineString(via.linea)
      // Caja de la vía con 3 m de holgura: evita medir la distancia de cada árbol del mapa contra cada vía.
      const [oeste, sur, este, norte] = turf.bbox(linea)
      const holgura = 0.00004
      const encima = arboles
        .filter((arbol) => {
          const [x, y] = arbol.geometry.coordinates as [number, number]
          return (
            x > oeste - holgura && x < este + holgura && y > sur - holgura && y < norte + holgura
          )
        })
        .filter((arbol) => turf.pointToLineDistance(arbol, linea, { units: 'meters' }) < 3)
      expect(encima, `árboles sobre ${via.id}`).toEqual([])
    }
    for (const pergola of propios.pergolas ?? []) {
      const area = turf.polygon([pergola.anillo])
      expect(
        arboles.filter((arbol) => turf.booleanPointInPolygon(arbol, area)),
        `árboles en ${pergola.id}`,
      ).toEqual([])
    }
    // La isla de una escultura no lleva ningún árbol; la de la azul, además, sus dos macizos completos.
    for (const escultura of propios.esculturas ?? []) {
      const enLaIsla = arboles.filter(
        (arbol) =>
          turf.distance(turf.centroid(arbol), turf.point(escultura.centro), { units: 'meters' }) <
          RADIO_DE_LA_ISLA_M + 0.5,
      )
      const lejos = (sitio: Position) =>
        !enLaIsla.some(
          (arbol) => turf.distance(turf.centroid(arbol), sitio, { units: 'meters' }) < 0.5,
        )
      const sitios =
        escultura.modelo === 'rotonda-pitahayas'
          ? [...sitiosDeMacizos(escultura.centro), ...sitiosDeMatorral(escultura.centro)]
          : []
      expect(
        enLaIsla.filter(({ properties }) => {
          const especie = properties.species
          return especie && FLORA[especie].clase === 'arbol'
        }),
        `árboles en ${escultura.id}`,
      ).toEqual([])
      expect(
        sitios.filter(lejos).length,
        `matas que faltan en ${escultura.id}`,
      ).toBeLessThanOrEqual(sitios.length * 0.1)
    }
    // La tierra de un parque para perros es el único suelo a mano que sí lleva árboles, y un estacionamiento los lleva
    // solo en sus islas y medianas.
    for (const cancha of (propios.canchas ?? []).filter((c) => c.superficie !== 'tierra')) {
      const area = turf.polygon([cancha.anillo])
      const islas =
        cancha.superficie === 'estacionamiento' && cancha.rumbo !== undefined
          ? detalleDeEstacionamiento(cancha.anillo, cancha.rumbo, cancha).islas.map((i) =>
              turf.polygon([i]),
            )
          : []
      expect(
        arboles.filter(
          (arbol) =>
            turf.booleanPointInPolygon(arbol, area) &&
            !islas.some((isla) => turf.booleanPointInPolygon(arbol, isla)),
        ),
        `árboles en ${cancha.id}`,
      ).toEqual([])
    }
  }, 30_000)

  it('un edificio suelto no es una zona: ninguna zona lleva su identificador', () => {
    const propios = read<{ sueltos?: { id: string }[] }>(
      '../../data/geographic/volumenes-propios.json',
    )
    const ids = new Set(plazas.plazas.map((plaza) => plaza.id))
    expect((propios.sueltos ?? []).filter((suelto) => ids.has(suelto.id))).toEqual([])
  })

  it('una plaza borrada ya no existe en el dataset: si una vive, su huella sobra', () => {
    const vivas = plazas.plazas.map((plaza) => plaza.id).filter((id) => borradas.has(id))
    expect(vivas, 'un id no puede estar a la vez en plazas.json y como borrado').toEqual([])
  })
})

describe('plantas de la capa 3D', () => {
  const b = readFileSync(new URL('../../public/map/realismo/arboles.bin', import.meta.url))
  const largo = b.readUInt32LE(0)
  const cabecera = JSON.parse(b.subarray(4, 4 + largo).toString()) as {
    instancias: number
    grupos: { especie: Especie; celdas: { count: number }[] }[]
  }
  const inicio = b.length - cabecera.instancias * 24
  let desde = 0
  const alturas = cabecera.grupos.flatMap(({ especie, celdas }) => {
    const n = celdas.reduce((s, c) => s + c.count, 0)
    const suyas = Array.from({ length: n }, (_, k) => b.readFloatLE(inicio + (desde + k) * 24 + 8))
    desde += n
    return FLORA[especie].clase === 'arbol' ? suyas : []
  })

  it('cada árbol mide entre 1½ y 3 pisos, y los altos son los menos', () => {
    expect(desde).toBe(cabecera.instancias)
    expect(alturas.length).toBeGreaterThan(1000)
    expect(Math.min(...alturas)).toBeGreaterThanOrEqual(4.5)
    expect(Math.max(...alturas)).toBeLessThanOrEqual(9)
    expect(alturas.filter((a) => a > 6).length / alturas.length).toBeLessThan(0.2)
  })
})
