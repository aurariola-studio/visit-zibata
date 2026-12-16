// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { ZIBATA_EXTENT } from '../../../config/map.ts'
import { buildMapStyle } from './buildMapStyle.ts'

const base = {
  tilesUrl: 'http://localhost/map/tiles.json',
  plazaBuildingsUrl: 'http://localhost/map/plaza-buildings.geojson',
  plazas: [],
  boundary: ZIBATA_EXTENT.boundary,
  areaBbox: ZIBATA_EXTENT.areaBbox,
  center: ZIBATA_EXTENT.center,
}
const realismo = { baseUrl: 'http://localhost/map/realismo/' }

const ids = (style: ReturnType<typeof buildMapStyle>) => style.layers.map((layer) => layer.id)

describe('estilo del mapa', () => {
  it('sin realismo no trae ninguna capa ni fuente de realismo', () => {
    const style = buildMapStyle(base)
    expect(ids(style).filter((id) => id.startsWith('realismo-'))).toEqual([])
    expect(Object.keys(style.sources).filter((id) => id.startsWith('realismo-'))).toEqual([])
    expect(ids(style)).toContain('outside-veil')
  })

  it('las piezas dibujadas a mano van en su propia capa, de esquinas rectas, y las demás redondeadas', () => {
    const style = buildMapStyle(base)
    const capa = (id: string) => style.layers.find((layer) => layer.id === id)
    expect(capa('plaza-buildings')?.layout).toMatchObject({
      'fill-extrusion-rounded-corner-distance': 0.8,
    })
    expect(capa('plaza-buildings-rectos')).toBeDefined()
    expect(capa('plaza-buildings-rectos')?.layout).toBeUndefined()
  })

  it('con realismo cada capa apunta a una fuente que existe y los ids no se repiten', () => {
    const style = buildMapStyle({ ...base, realismo })
    const layerIds = ids(style)
    expect(new Set(layerIds).size).toBe(layerIds.length)
    for (const layer of style.layers) {
      if ('source' in layer && layer.source) expect(style.sources).toHaveProperty(layer.source)
    }
  })

  it('pone el relieve sobre el suelo y bajo los usos de suelo, y las calles de la región sustituyen al velo', () => {
    const layerIds = ids(buildMapStyle({ ...base, realismo }))
    const pos = (id: string) => layerIds.indexOf(id)
    expect(pos('zibata-ground')).toBeLessThan(pos('realismo-tinte'))
    expect(pos('realismo-tinte')).toBeLessThan(pos('realismo-relieve'))
    expect(pos('realismo-relieve')).toBeLessThan(pos('landuse-built'))
    // El borde de pasto de las avenidas queda debajo del suelo, las canchas y los estacionamientos.
    for (const id of layerIds.filter((l) => l.endsWith('-pasto')))
      expect(layerIds.indexOf(id), id).toBeLessThan(pos('landuse-built'))
    expect(layerIds.filter((l) => l.endsWith('-pasto'))).not.toHaveLength(0)
    expect(pos('landuse-built')).toBeLessThan(pos('realismo-suelo'))
    expect(pos('realismo-suelo')).toBeLessThan(pos('landuse-green'))
    expect(layerIds).not.toContain('outside-veil')
    expect(pos('road-street')).toBeLessThan(pos('realismo-vias-autopista'))
    expect(pos('realismo-vias-autopista')).toBeLessThan(pos('buildings'))
  })

  it('con realismo los pisos duros tapan a los andadores, y el pasto y las pistas no', () => {
    const style = buildMapStyle({ ...base, realismo })
    const capas = ids(style)
    expect(capas.indexOf('road-path')).toBeGreaterThan(capas.indexOf('realismo-cancha-cesped'))
    expect(capas.indexOf('road-path-concreto')).toBeLessThan(
      capas.indexOf('landuse-pitch-pavimento'),
    )
    expect(capas.indexOf('road-street')).toBeGreaterThan(capas.indexOf('canchas-rayas'))
    const pavimento = style.layers.find((layer) => layer.id === 'landuse-pitch-pavimento')
    const filtro = JSON.stringify(pavimento && 'filter' in pavimento && pavimento.filter)
    expect(filtro).toContain('["!",["has","cruce"]]')
    expect(filtro).toContain('"cesped","tierra"')
  })

  it('las islas de un estacionamiento se vuelven a pintar encima de su asfalto', () => {
    const { layers } = buildMapStyle({ ...base, realismo })
    const pavimento = layers.find((layer) => layer.id === 'landuse-pitch-pavimento')
    expect(JSON.stringify(pavimento && 'filter' in pavimento && pavimento.filter)).toContain(
      '["any",["has","isla"],',
    )
  })

  it('con realismo las canchas llevan rayas sobre su superficie y los andadores van continuos', () => {
    const style = buildMapStyle({ ...base, realismo })
    const layerIds = ids(style)
    // Primero la superficie y su moteado, luego las franjas de corte y la orilla de la alberca, y las rayas encima.
    const orden = [
      'landuse-pitch',
      'realismo-cancha-cesped',
      'canchas-franjas',
      'realismo-alberca-orilla',
      'realismo-alberca-borde',
      'canchas-rayas',
      'canchas-cerco',
    ].map((id) => layerIds.indexOf(id))
    expect(orden.every((i) => i >= 0)).toBe(true)
    expect([...orden].sort((a, b) => a - b)).toEqual(orden)
    // Las franjas no se pintan como rayas blancas.
    const rayas = style.layers.find((layer) => layer.id === 'canchas-rayas')
    expect(rayas && 'filter' in rayas && rayas.filter).toEqual([
      '!',
      ['in', ['get', 'tipo'], ['literal', ['franja', 'guarnicion']]],
    ])
    const andador = style.layers.find((layer) => layer.id === 'road-path')
    expect(andador?.type === 'line' && andador.paint?.['line-dasharray']).toBeUndefined()
    // Sin realismo no salen las banquetas ni los trozos; con él no salen los andadores que sustituyen.
    expect(JSON.stringify(andador && 'filter' in andador && andador.filter)).toContain('recortado')
    const normal = buildMapStyle(base).layers.find((l) => l.id === 'road-path')
    expect(JSON.stringify(normal && 'filter' in normal && normal.filter)).toContain('realista')
    // El concreto con juntas es solo del realismo, encima del andador liso.
    expect(ids(buildMapStyle(base))).not.toContain('road-path-concreto')
    expect(ids(style).indexOf('road-path-concreto')).toBe(ids(style).indexOf('road-path') + 1)
    expect(ids(buildMapStyle(base))).not.toContain('canchas-rayas')
  })

  it('el sitio de una zona se puede tocar y no lleva color, con realismo y sin él', () => {
    for (const opciones of [base, { ...base, realismo }]) {
      const sitio = buildMapStyle(opciones).layers.find((l) => l.id === 'plaza-sites-fill')
      expect(sitio?.paint).toMatchObject({ 'fill-opacity': 0 })
    }
  })

  it('acredita con una sola frase, la misma con realismo y sin él', () => {
    for (const opciones of [base, { ...base, realismo }]) {
      const creditos = Object.values(buildMapStyle(opciones).sources).flatMap((fuente) =>
        'attribution' in fuente && fuente.attribution ? [fuente.attribution] : [],
      )
      expect(creditos).toHaveLength(1)
      const texto = document.createElement('p')
      texto.innerHTML = creditos[0] ?? ''
      expect(texto.textContent).toBe(
        '© OpenStreetMap, Overture Maps, ESA, Copernicus, DLR, Airbus, Mapterhorn & Google.',
      )
    }
  })

  it('los rótulos son un solo estándar: una letra, un peso, dos tamaños', () => {
    const style = buildMapStyle(base)
    const rotulos = style.layers.filter((layer) => layer.type === 'symbol')
    expect(rotulos.map((layer) => layer.id)).toEqual([
      'road-label',
      'place-label-district',
      'place-label-landscape',
    ])

    const fuentes = new Set<string>()
    const tamanos = new Set<number>()
    for (const capa of rotulos) {
      const layout = capa.layout ?? {}
      for (const fuente of layout['text-font'] as string[]) fuentes.add(fuente)
      tamanos.add(layout['text-size'] as number)
    }
    expect([...fuentes]).toEqual(['Special Gothic Medium'])
    expect([...tamanos].sort((a, b) => a - b)).toEqual([10, 12])

    // La marca de agua del desarrollo se retiró: no queda ningún rótulo fuera del estándar.
    expect(ids(style)).not.toContain('zibata-name')
    expect(style.sources).not.toHaveProperty('area-label')
    expect(Object.keys(style['font-faces'] as Record<string, string>)).toEqual([
      'Special Gothic Medium',
    ])
  })
})
