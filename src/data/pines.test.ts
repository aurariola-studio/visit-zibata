/**
 * El freno de los pines propios, sobre los datos reales: más de tres alrededor de una misma zona se enciman. Si falla,
 * se decide si ese tipo solo enseña sus pines al filtrar (ver docs/MAPA.md).
 */
import { describe, expect, it } from 'vitest'
import categoriasJson from '../../data/commercial/categories.json' with { type: 'json' }
import lugaresJson from '../../data/commercial/places.json' with { type: 'json' }
import plazasJson from '../../data/commercial/plazas.json' with { type: 'json' }
import { pinesDeComercios } from '../features/filters/filters.ts'
import { buildCatalog } from './catalog.ts'
import { CategoriesFileSchema, PlacesFileSchema, PlazasFileSchema } from './schemas.ts'

const MAXIMO_POR_ZONA = 3

describe('pines propios', () => {
  it(`ninguna zona tiene más de ${MAXIMO_POR_ZONA}`, () => {
    const catalog = buildCatalog(
      CategoriesFileSchema.parse(categoriasJson).categories,
      PlazasFileSchema.parse(plazasJson).plazas,
      PlacesFileSchema.parse(lugaresJson).places,
    )
    const porZona = new Map<string, string[]>()
    for (const pin of pinesDeComercios(catalog)) {
      const zona = catalog.placeById.get(pin.placeId)?.plazaId ?? ''
      porZona.set(zona, [...(porZona.get(zona) ?? []), pin.name])
    }
    expect([...porZona].filter(([, pines]) => pines.length > MAXIMO_POR_ZONA)).toEqual([])
  })
})
