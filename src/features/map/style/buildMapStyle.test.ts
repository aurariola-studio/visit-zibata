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
    expect(pos('landuse-built')).toBeLessThan(pos('realismo-suelo'))
    expect(pos('realismo-suelo')).toBeLessThan(pos('landuse-green'))
    expect(layerIds).not.toContain('outside-veil')
    expect(pos('road-street')).toBeLessThan(pos('realismo-vias-autopista'))
    expect(pos('realismo-vias-autopista')).toBeLessThan(pos('buildings'))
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
