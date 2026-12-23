/**
 * Conjuntos con disposición generada (data/geographic/conjuntos.json): lee el contorno del terreno en el OSM crudo
 * y le pide a `disponerConjunto` los edificios y las amenidades. Lo usa `build-map.ts`.
 */
import * as turf from '@turf/turf'
import { aLocal } from '../realismo/lib.ts'
import { disponerAnahuac } from './anahuac.ts'
import { disponerAndersen } from './andersen.ts'
import { disponerCactario } from './cactario.ts'
import { disponerCampoGolf, type TrazosCampoGolf } from './campogolf.ts'
import { disponerCarvani } from './carvani.ts'
import type { Punto } from './casas.ts'
import { disponerCentro, disponerNwl } from './centro.ts'
import { disponerChichimequillas } from './chichimequillas.ts'
import { disponerCondesa } from './condesa.ts'
import { disponerCondesa2 } from './condesa2.ts'
import { type Conjunto, disponerConjunto } from './conjuntos.ts'
import { disponerDiscovery } from './discovery.ts'
import { disponerEntrada } from './entrada.ts'
import { disponerEntradaAnahuac } from './entradaanahuac.ts'
import { disponerGlorieta } from './glorieta.ts'
import { disponerGlorietaAnillo } from './glorietaanillo.ts'
import { disponerGlorietaCeiba } from './glorietaceiba.ts'
import { disponerGlorietaDiscovery } from './glorietadiscovery.ts'
import { disponerGlorietaGeneral } from './glorietageneral.ts'
import { disponerGolf } from './golf.ts'
import { disponerHeb } from './heb.ts'
import { disponerIntercepta, disponerPlanta } from './intercepta.ts'
import { disponerJamadi } from './jamadi.ts'
import { disponerLagoTown, type TrazosLagoTown } from './lagotown.ts'
import { disponerLocal } from './local.ts'
import { disponerLuna } from './luna.ts'
import { disponerMol } from './mol.ts'
import { disponerNandu } from './nandu.ts'
import { disponerParqueNandu } from './parquenandu.ts'
import { disponerParqueSaki } from './parquesaki.ts'
import { disponerPaseo } from './paseo.ts'
import { paths, readJson } from './paths.ts'
import { disponerPickspot } from './pickspot.ts'
import { comprobarPortal, edificioDePortal } from './portales.ts'
import { recortarContraVias } from './recorteDeVias.ts'
import { callesDeRobles, disponerRobles } from './robles.ts'
import { disponerSabbia } from './sabbia.ts'
import { disponerParqueTahi } from './tahi.ts'
import { disponerTotemsDiscovery } from './totemsdiscovery.ts'
import {
  disponerAltus,
  disponerAsturiano,
  disponerLoop,
  disponerOxxo,
  disponerWalmart,
} from './walmart.ts'
import { disponerXenica } from './xenica.ts'
import { disponerXentric } from './xentric.ts'
import { disponerXentricZibata } from './xentriczibata.ts'
import { disponerZielo } from './zielo.ts'
import { aLngLat, dispuestas } from './zonasCasas.ts'
import { disponerZuri } from './zuri.ts'

export interface ZonaConjunto {
  id: string
  nombre: string
  /** `altana` (por omisión) se arma sobre el polígono de OpenStreetMap; `robles`, sobre su circuito de calles; `sabbia`, sobre las huellas abiertas de sus bloques; `zuri`, sobre las calles internas de su polígono; `xentric`, sobre el plano de rentas y las huellas abiertas de la plaza; `paseo`, sobre la huella abierta de un pabellón y la ubicación de los locales; `xentriczibata`, sobre las huellas abiertas de sus dos extremos y la ubicación de los locales. */
  tipo?:
    | 'altana'
    | 'robles'
    | 'sabbia'
    | 'zuri'
    | 'xentric'
    | 'paseo'
    | 'xentriczibata'
    | 'condesa2'
    | 'nandu'
    | 'anahuac'
    | 'heb'
    | 'zielo'
    | 'local'
    | 'centro'
    | 'nwl'
    | 'condesa'
    | 'pickspot'
    | 'walmart'
    | 'loop'
    | 'oxxo'
    | 'asturiano'
    | 'altus'
    | 'mol'
    | 'intercepta'
    | 'planta'
    | 'carvani'
    | 'andersen'
    | 'discovery'
    | 'cactario'
    | 'xenica'
    | 'golf'
    | 'luna'
    | 'jamadi'
    | 'parquenandu'
    | 'parquesaki'
    | 'parquetahi'
    | 'glorieta'
    | 'glorietaanillo'
    | 'glorietaceiba'
    | 'glorietageneral'
    | 'campogolf'
    | 'lagotown'
    | 'glorietadiscovery'
    | 'totemsdiscovery'
    | 'entrada'
    | 'chichimequillas'
    | 'entradaanahuac'
  /** Plaza comercial o punto de interés (data/commercial/plazas.json) al que dibuja: con él no es un condominio (ni jardín ni baldíos alrededor). */
  plazaId?: string
  /** Amenidades dentro de un parque: ni lote ni banqueta de condominio, y el parque se sigue sembrando. */
  parque?: true
  /** Modelado pero sin publicar: `true` lo saca del mapa (ahí se ven los datos abiertos) y `bloques` deja solo sus edificios, sin modelo. */
  oculto?: true | 'bloques'
  /** Losas, guarnición y mobiliario como el campus (lib/acabado.ts). Sin el campo, el suelo de siempre. */
  acabado?: true
  /** Calles de servicio de OpenStreetMap que la disposición reemplaza (los pasillos del estacionamiento): no se dibujan ni cuentan como guarda. */
  viasOmitidas?: number[]
  /** Archivo de data/geographic con los trazos del campo de golf (`campogolf`). */
  trazos?: string
  /** Id de la vía de OSM con el contorno; falta en Los Robles y en Sabbia, que no lo tienen. */
  osmWay?: number
  /** Terreno del condominio cuando OpenStreetMap no trae su polígono: se pinta como el de los demás. */
  lote?: [number, number][]
  /** Encuadre del terreno, para saber cuándo pedir los modelos de sus edificios. */
  bbox: [number, number, number, number]
  /** Índices (en casasModelos.ts) de los modelos. Altana: ala tipo A, ala tipo B y edificio de amenidades. Los Robles: Acacia, Olivo, Roble, Encino y casa club. Sabbia: el módulo de cuatro niveles y su zona de fogatero. Zuri: dos casas y el edificio de amenidades. */
  modelos: number[]
  /** Dos puntos (lng, lat): el origen del plano y hacia dónde corre (en Zuri, el centro del edificio de amenidades y hacia dónde mira). */
  eje: [[number, number], [number, number]]
}

export interface ConjuntoDispuesto {
  zona: ZonaConjunto
  /** Contorno en longitud y latitud, anillo cerrado. */
  contorno: [number, number][]
  conjunto: Conjunto
}

interface ElementoOsm {
  type: string
  id: number
  tags?: Record<string, string>
  geometry?: { lat: number; lon: number }[]
}

/** Vías por las que pasan coches: el campo de golf no las pisa. */
const CALZADAS = [
  'residential',
  'tertiary',
  'secondary',
  'primary',
  'trunk',
  'unclassified',
  'living_street',
]

type HuellaDelMapa = [number, number, number, number, [number, number][][]]
let huellasDelMapa: HuellaDelMapa[] | undefined
/** Las huellas de Overture (las que dibuja el mapa) con su caja, leídas una sola vez. */
function edificiosDelMapa(): HuellaDelMapa[] {
  huellasDelMapa ??= readJson<{
    features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[]
  }>(paths.rawBuildings).features.map((f) => {
    const poligonos = (
      f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    ) as [number, number][][][]
    const anillos = poligonos.map((p) => p[0] as [number, number][])
    const todos = anillos.flat()
    const lngs = todos.map((p) => p[0])
    const lats = todos.map((p) => p[1])
    return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats), anillos]
  })
  return huellasDelMapa
}

export function conjuntosDispuestos(osm: readonly ElementoOsm[]): ConjuntoDispuesto[] {
  // Los edificios de los conjuntos ya dispuestos: los siguientes no se les arriman.
  const previos: Punto[][] = []
  const lista = readJson<{ conjuntos: ZonaConjunto[] }>(paths.conjuntos).conjuntos.map((zona) => {
    const dispuesto = disponer(zona, previos)
    // El portal de entrada: otro modelo más de la zona, que se dibuja con el resto de sus piezas.
    const portal = edificioDePortal(zona.id)
    if (portal) {
      comprobarPortal(portal, [...dispuesto.conjunto.edificios, ...dispuesto.conjunto.suelos])
      dispuesto.conjunto.edificios.push({ ...portal, modelo: zona.modelos.length })
      zona.modelos = [...zona.modelos, portal.modelo]
    }
    previos.push(...dispuesto.conjunto.edificios.map((e) => e.anillo))
    return dispuesto
  })
  cederTerreno(lista)
  // Al final: los vecinos se acomodan igual esté publicado o no.
  return lista.flatMap((c) => {
    if (!c.zona.oculto) return [c]
    if (c.zona.oculto === true) return []
    const { acabado: _acabado, viasOmitidas: _vias, ...zona } = c.zona
    const edificios = c.conjunto.edificios
      .filter((e) => (e.modelo ?? 0) === 0)
      .map(({ ala: _ala, ...e }) => ({ ...e, bloque: true as const }))
    return [
      { ...c, zona, conjunto: { edificios, suelos: [], andadores: [], pergolas: [], arboles: [] } },
    ]
  })

  function disponer(zona: ZonaConjunto, previos: readonly Punto[][]): ConjuntoDispuesto {
    const [a, b] = zona.eje.map(([lng, lat]) => aLocal(lng, lat)) as [Punto, Punto]
    // Las calles de OpenStreetMap que quedan cerca: nada del conjunto puede pisarlas.
    const callesCerca = (cerca: (p: Punto) => boolean): Punto[][] =>
      osm
        .filter(
          (e) =>
            e.type === 'way' && e.tags?.highway && e.geometry && !zona.viasOmitidas?.includes(e.id),
        )
        .map((e) => (e.geometry ?? []).map((p) => aLocal(p.lon, p.lat)))
        .filter((linea) => linea.some(cerca))
    if (zona.tipo === 'robles') {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 220)
      // Su circuito va en `viasOmitidas`: aquí vuelve corregido, y también cuenta como calle.
      const circuito = osm.find((e) => e.id === zona.viasOmitidas?.[0])?.geometry
      if (!circuito) throw new Error(`conjuntos ${zona.id}: falta su circuito en osm.json`)
      const linea = circuito.map((p) => aLocal(p.lon, p.lat))
      const propias = callesDeRobles(linea, [a, b])
      const conjunto = { ...disponerRobles([a, b], [...calles, ...propias]), calles: propias }
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'sabbia') {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 320)
      // Las casas de Dos Aguas, que quedan al otro lado de la calle: los módulos no se les arriman.
      const vecinas = dispuestas(osm, true).flatMap((z) =>
        z.disposicion.lotes.map((l) => [...l, l[0] as Punto]),
      )
      const conjunto = disponerSabbia([a, b], calles, vecinas)
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'xentric') {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 200)
      const conjunto = disponerXentric([a, b], calles, previos)
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'paseo') {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 200)
      const conjunto = disponerPaseo([a, b], calles, previos)
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    const PLAZAS = {
      heb: disponerHeb,
      zielo: disponerZielo,
      centro: disponerCentro,
      nwl: disponerNwl,
      condesa: disponerCondesa,
      pickspot: disponerPickspot,
      walmart: disponerWalmart,
      loop: disponerLoop,
      oxxo: disponerOxxo,
      asturiano: disponerAsturiano,
      altus: disponerAltus,
      mol: disponerMol,
      intercepta: disponerIntercepta,
      planta: disponerPlanta,
      carvani: disponerCarvani,
      andersen: disponerAndersen,
      discovery: disponerDiscovery,
      cactario: disponerCactario,
      xenica: disponerXenica,
      golf: disponerGolf,
      luna: disponerLuna,
      condesa2: disponerCondesa2,
      nandu: disponerNandu,
      anahuac: disponerAnahuac,
      jamadi: disponerJamadi,
      parquenandu: disponerParqueNandu,
      parquesaki: disponerParqueSaki,
      parquetahi: disponerParqueTahi,
      glorieta: disponerGlorieta,
      glorietaanillo: disponerGlorietaAnillo,
      glorietaceiba: disponerGlorietaCeiba,
      glorietadiscovery: disponerGlorietaDiscovery,
      totemsdiscovery: disponerTotemsDiscovery,
      entrada: disponerEntrada,
    }
    if (zona.tipo === 'lagotown') {
      const conjunto = disponerLagoTown(
        readJson<TrazosLagoTown>(paths.trazosDeGolf(zona.trazos ?? '')),
        aLocal,
      )
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'campogolf') {
      // El lago de OpenStreetMap, si la zona lo nombra; los demás van trazados en su archivo.
      const lago = zona.osmWay
        ? osm.find((e) => e.type === 'way' && e.id === zona.osmWay)?.geometry
        : []
      if (!lago) throw new Error(`conjuntos ${zona.id}: el lago ${zona.osmWay} no está en osm.json`)
      const trazos = readJson<TrazosCampoGolf>(paths.trazosDeGolf(zona.trazos ?? ''))
      const [oeste, sur, este, norte] = trazos.bbox
      const margen = 0.0004
      // Las veredas de OpenStreetMap que cruzan el campo: a ellas se pegan las orillas del trazo.
      const veredas = osm
        .filter(
          (e) =>
            e.type === 'way' &&
            ['path', 'footway', 'track', 'service', 'cycleway', 'pedestrian'].includes(
              e.tags?.highway ?? '',
            ) &&
            (e.geometry ?? []).some(
              (p) =>
                p.lon > oeste - margen &&
                p.lon < este + margen &&
                p.lat > sur - margen &&
                p.lat < norte + margen,
            ),
        )
        .map((e) => (e.geometry ?? []).map((p) => aLocal(p.lon, p.lat)))
      const enCaja = (p: { lat: number; lon: number }) =>
        p.lon > oeste - margen &&
        p.lon < este + margen &&
        p.lat > sur - margen &&
        p.lat < norte + margen
      const delOsm = osm
        .filter(
          (e) =>
            e.type === 'way' && e.tags?.building !== undefined && (e.geometry ?? []).some(enCaja),
        )
        .map((e) => (e.geometry ?? []).map((p) => aLocal(p.lon, p.lat)))
      // Los edificios que se dibujan en el mapa son los de Overture: sin ellos el pasto pasa por debajo de las casas.
      const delMapa = edificiosDelMapa()
        .filter(
          ([o, s, e, n]) =>
            o < este + margen && e > oeste - margen && s < norte + margen && n > sur - margen,
        )
        .flatMap(([, , , , anillos]) => anillos.map((a) => a.map(([lng, lat]) => aLocal(lng, lat))))
      const edificios = [...delOsm, ...delMapa].filter((anillo) => anillo.length >= 4)
      // Las calzadas por las que pasan coches: el campo no las pisa (los caminos de carrito ya son referencia, no estorbo).
      const calzadas = osm
        .filter(
          (e) =>
            e.type === 'way' &&
            CALZADAS.includes(e.tags?.highway ?? '') &&
            (e.geometry ?? []).some(enCaja),
        )
        .map((e) => (e.geometry ?? []).map((p) => aLocal(p.lon, p.lat)))
      const conjunto = disponerCampoGolf(
        trazos,
        lago.map((p) => aLocal(p.lon, p.lat)),
        aLocal,
        veredas,
        edificios,
        calzadas,
      )
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'glorietageneral') {
      const geometria = osm.find((e) => e.type === 'way' && e.id === zona.osmWay)?.geometry
      if (!geometria?.length)
        throw new Error(`conjuntos ${zona.id}: la vía ${zona.osmWay} no está en osm.json`)
      const conjunto = disponerGlorietaGeneral(
        geometria.map((p) => aLocal(p.lon, p.lat)),
        zona.osmWay as number,
      )
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'chichimequillas' || zona.tipo === 'entradaanahuac') {
      // Sus calzadas llegan por su id, ya en metros locales.
      const via = (id: number): Punto[] =>
        (osm.find((e) => e.type === 'way' && e.id === id)?.geometry ?? []).map((p) =>
          aLocal(p.lon, p.lat),
        )
      const disponer =
        zona.tipo === 'entradaanahuac' ? disponerEntradaAnahuac : disponerChichimequillas
      const conjunto = disponer([a, b], via)
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'local' || (zona.tipo && zona.tipo in PLAZAS)) {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 200)
      const conjunto =
        zona.tipo === 'local'
          ? disponerLocal([a, b], calles, zona.modelos[0] as number)
          : PLAZAS[zona.tipo as keyof typeof PLAZAS]([a, b], calles)
      if (zona.tipo === 'parquetahi') {
        // El trazo viene de una captura y no empata con las calles del mapa: lo que pisa calzada o banqueta se quita.
        const [o, s, e, n] = zona.bbox
        const margen = 0.0006
        const vias = osm
          .filter(
            (el) =>
              el.type === 'way' &&
              CALZADAS.includes(el.tags?.highway ?? '') &&
              !zona.viasOmitidas?.includes(el.id) &&
              (el.geometry ?? []).some(
                (p) =>
                  p.lon > o - margen &&
                  p.lon < e + margen &&
                  p.lat > s - margen &&
                  p.lat < n + margen,
              ),
          )
          .map((el) => ({
            clase: el.tags?.highway ?? '',
            unSentido: el.tags?.oneway === 'yes',
            linea: (el.geometry ?? []).map((p): [number, number] => [p.lon, p.lat]),
          }))
        recortarContraVias(conjunto, vias, ['obra', 'cesped', 'tierra-seca'])
      }
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    if (zona.tipo === 'xentriczibata') {
      const calles = callesCerca((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 200)
      const conjunto = disponerXentricZibata([a, b], calles, previos)
      const contorno = aLngLat(conjunto.contorno ?? [])
      contorno.push(contorno[0] as [number, number])
      return { zona, contorno, conjunto }
    }
    const geometria = osm.find((e) => e.type === 'way' && e.id === zona.osmWay)?.geometry
    if (!geometria?.length)
      throw new Error(`conjuntos ${zona.id}: la vía ${zona.osmWay} no está en osm.json`)
    const poligono = geometria.map((p) => aLocal(p.lon, p.lat))
    const contorno = geometria.map((p): [number, number] => [p.lon, p.lat])
    const xs = poligono.map((p) => p[0])
    const ys = poligono.map((p) => p[1])
    const calles = callesCerca(
      (p) =>
        p[0] > Math.min(...xs) - 30 &&
        p[0] < Math.max(...xs) + 30 &&
        p[1] > Math.min(...ys) - 30 &&
        p[1] < Math.max(...ys) + 30,
    )
    if (zona.tipo === 'zuri') {
      // Dosaguas es vecina por el este: ninguna casa de Zuri puede caer en su polígono.
      const prohibidos = readJson<{ zonas: { osmWay: number }[] }>(paths.casas)
        .zonas.map((z) => osm.find((e) => e.type === 'way' && e.id === z.osmWay)?.geometry ?? [])
        .map((g) => g.map((p) => aLocal(p.lon, p.lat)))
      const conjunto = disponerZuri(calles, { poligono, prohibidos, amenidades: [a, b] })
      // El contorno de Zuri es el de sus casas, no el polígono: lo que no se modeló conserva sus huellas abiertas.
      const hull = aLngLat(conjunto.contorno ?? [])
      hull.push(hull[0] as [number, number])
      return { zona, contorno: hull, conjunto }
    }
    return { zona, contorno, conjunto: disponerConjunto(poligono, [a, b], calles) }
  }
}

export { aLngLat }

/** El pavimento de un conjunto cede lo que ocupa la `reserva` de otro: una torre no se para sobre cajones de estacionamiento. */
function cederTerreno(lista: readonly ConjuntoDispuesto[]): void {
  for (const { conjunto: dueno } of lista) {
    for (const hueco of dueno.reserva ?? []) {
      for (const { conjunto } of lista) {
        if (conjunto === dueno) continue
        for (const suelo of conjunto.suelos) {
          if (suelo.superficie !== 'estacionamiento' && suelo.superficie !== 'asfalto') continue
          const resto = turf.difference(
            turf.featureCollection([turf.polygon([suelo.anillo]), turf.polygon([hueco])]),
          )
          if (!resto) continue
          const partes =
            resto.geometry.type === 'Polygon'
              ? [resto.geometry.coordinates]
              : resto.geometry.coordinates
          if (partes.length === 0) continue
          const mayor = partes.reduce((a, b) =>
            turf.area(turf.polygon(b)) > turf.area(turf.polygon(a)) ? b : a,
          )
          suelo.anillo = mayor[0] as Punto[]
        }
      }
    }
  }
}
