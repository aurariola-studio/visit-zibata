import { describe, expect, it } from 'vitest'
import { buildCatalog } from '../../data/catalog.ts'
import { catalogFixture, categoriesFixture, makePlace, plazasFixture } from '../../test/fixtures.ts'
import type { Category } from '../../types/domain.ts'
import { createSearchIndex } from '../search/searchIndex.ts'
import {
  applyFilters,
  categoriesOf,
  countByCategory,
  countByPlaza,
  EMPTY_FILTERS,
  hasActiveFilters,
  pinesDeComercios,
} from './filters.ts'

const catalog = catalogFixture()
const index = createSearchIndex(catalog)
const ids = (places: { id: string }[]) => places.map((place) => place.id)

describe('applyFilters', () => {
  it('sin filtros devuelve todos los lugares activos', () => {
    expect(ids(applyFilters(catalog, index, EMPTY_FILTERS))).toEqual([
      'cafe-aurora',
      'tacos-el-farol',
      'pizza-norte',
      'panaderia-trigo',
    ])
  })

  it('filtra por categoría', () => {
    const result = applyFilters(catalog, index, {
      ...EMPTY_FILTERS,
      categoryId: 'desayunos-y-cafe',
    })
    expect(ids(result)).toEqual(['cafe-aurora', 'panaderia-trigo'])
  })

  it('combina plaza y categoría', () => {
    const result = applyFilters(catalog, index, {
      ...EMPTY_FILTERS,
      categoryId: 'desayunos-y-cafe',
      plazaId: 'plaza-sur',
    })
    expect(ids(result)).toEqual(['panaderia-trigo'])
  })

  it('combina búsqueda y categoría', () => {
    const result = applyFilters(catalog, index, {
      ...EMPTY_FILTERS,
      query: 'norte',
      categoryId: 'pizza',
    })
    expect(ids(result)).toEqual(['pizza-norte'])
  })

  it('filtra por favoritos', () => {
    const result = applyFilters(
      catalog,
      index,
      { ...EMPTY_FILTERS, favoritesOnly: true },
      new Set(['trigo', 'tacos-el-farol']),
    )
    expect(ids(result)).toEqual(['tacos-el-farol'])
  })

  it('una clase entera deja solo los locales de los lugares de esa clase', () => {
    // Las plazas del fixture son de clase plaza; ninguna es parque.
    expect(ids(applyFilters(catalog, index, { ...EMPTY_FILTERS, claseId: 'plaza' }))).toHaveLength(
      4,
    )
    expect(applyFilters(catalog, index, { ...EMPTY_FILTERS, claseId: 'parque' })).toEqual([])
    expect(hasActiveFilters({ ...EMPTY_FILTERS, claseId: 'parque' })).toBe(true)
  })

  it('devuelve lista vacía cuando nada coincide', () => {
    expect(applyFilters(catalog, index, { ...EMPTY_FILTERS, query: 'sushi' })).toEqual([])
  })
})

describe('utilidades de filtros', () => {
  it('detecta filtros activos (la plaza no cuenta)', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: 'a' })).toBe(false)
    // Coherente con la búsqueda: varias letras sueltas no filtran, así que no cuentan como filtro.
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: 'a b' })).toBe(false)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: 'ta' })).toBe(true)
    expect(hasActiveFilters({ ...EMPTY_FILTERS, categoryId: 'pizza' })).toBe(true)
  })

  it('cualquier giro lleva al local a su estante', () => {
    // Si la panadería también hace tacos, sale al filtrar tacos aunque lo suyo sea el pan.
    const pan = makePlace({
      id: 'pan-con-tacos',
      plazaId: 'plaza-sur',
      giros: ['panaderia', 'taqueria'],
    })
    expect(categoriesOf(pan, catalog)).toEqual(['desayunos-y-cafe', 'tacos-y-antojitos'])
  })

  it('sin texto, el local que lleva la categoría de primer giro va antes', () => {
    // La pastilla de una categoría hace de consulta: el orden es el mismo que el de la búsqueda.
    const propio = buildCatalog(categoriesFixture, plazasFixture, [
      makePlace({ id: 'pan-segundo', plazaId: 'plaza-norte', giros: ['pizza', 'panaderia'] }),
      makePlace({ id: 'pan-primero', plazaId: 'plaza-norte', giros: ['panaderia', 'pizza'] }),
    ])
    const result = applyFilters(propio, createSearchIndex(propio), {
      ...EMPTY_FILTERS,
      categoryId: 'desayunos-y-cafe',
    })
    expect(ids(result)).toEqual(['pan-primero', 'pan-segundo'])
  })

  it('"Bancos" trae los bancos estén donde estén, también dentro de una plaza', () => {
    const bancos: Category = {
      ...(categoriesFixture[0] as Category),
      id: 'bancos-y-cajeros',
      slug: { es: 'bancos-y-cajeros', en: 'banks' },
      label: { es: 'Bancos' },
      giros: [{ id: 'banco', label: { es: 'Banco' }, icon: 'coffee', synonyms: [], general: true }],
    }
    const propio = buildCatalog([...categoriesFixture, bancos], plazasFixture, [
      makePlace({ id: 'banco-dentro', plazaId: 'plaza-norte', giros: ['banco'] }),
      makePlace({ id: 'pizzeria', plazaId: 'plaza-norte', giros: ['pizza'] }),
    ])
    const filtrados = applyFilters(propio, createSearchIndex(propio), {
      ...EMPTY_FILTERS,
      claseId: 'banco',
    })
    expect(ids(filtrados)).toEqual(['banco-dentro'])
  })

  it('un negocio de un tipo no lleva pin propio dentro de una zona de ese mismo tipo', () => {
    const escuelas: Category = {
      ...(categoriesFixture[0] as Category),
      id: 'escuelas-y-universidades',
      slug: { es: 'escuelas', en: 'schools' },
      label: { es: 'Escuelas' },
      giros: [
        { id: 'escuela', label: { es: 'Escuela' }, icon: 'coffee', synonyms: [], general: true },
      ],
    }
    const [plaza, otra] = plazasFixture
    if (!plaza || !otra) throw new Error('sin zonas de ejemplo')
    const location = { lat: 20.68, lng: -100.32 }
    const propio = buildCatalog(
      [...categoriesFixture, escuelas],
      [plaza, { ...otra, clase: 'escuela' }],
      [
        makePlace({ id: 'kinder-en-plaza', plazaId: plaza.id, giros: ['escuela'], location }),
        makePlace({ id: 'campus', plazaId: otra.id, giros: ['escuela'], location }),
        makePlace({ id: 'cafe-del-campus', plazaId: otra.id, giros: ['pizza'], location }),
      ],
    )
    expect(pinesDeComercios(propio).map((pin) => pin.placeId)).toEqual(['kinder-en-plaza'])
    // Y Escuelas son las escuelas, no todo lo que hay en el campus.
    const filtrados = applyFilters(propio, createSearchIndex(propio), {
      ...EMPTY_FILTERS,
      claseId: 'escuela',
    })
    expect(ids(filtrados).sort()).toEqual(['campus', 'kinder-en-plaza'])
  })

  it('un banco dentro de una zona lleva su pin; la zona solo lo cuenta si cumple algo más', () => {
    const bancos: Category = {
      ...(categoriesFixture[0] as Category),
      id: 'bancos-y-cajeros',
      slug: { es: 'bancos-y-cajeros', en: 'banks' },
      label: { es: 'Bancos' },
      giros: [{ id: 'banco', label: { es: 'Banco' }, icon: 'coffee', synonyms: [], general: true }],
    }
    const propio = buildCatalog([...categoriesFixture, bancos], plazasFixture, [
      makePlace({
        id: 'banco-ubicado',
        plazaId: 'plaza-norte',
        giros: ['banco'],
        location: { lat: 20.68, lng: -100.32 },
      }),
      makePlace({ id: 'banco-sin-sitio', plazaId: 'plaza-sur', giros: ['banco'], location: null }),
      makePlace({
        id: 'pizzeria',
        plazaId: 'plaza-norte',
        giros: ['pizza'],
        location: { lat: 20.68, lng: -100.32 },
      }),
    ])
    const pines = pinesDeComercios(propio)
    expect(pines.map((pin) => [pin.placeId, pin.clase])).toEqual([['banco-ubicado', 'banco']])
    const filtrados = applyFilters(propio, createSearchIndex(propio), {
      ...EMPTY_FILTERS,
      claseId: 'banco',
    })
    // Con Bancos, la zona del que tiene pin no suma; la del que no tiene ubicación se queda con él.
    expect(countByPlaza(filtrados, pines)).toEqual(
      new Map([
        ['pin-banco-ubicado', 1],
        ['plaza-sur', 1],
      ]),
    )
    // Si además cumple otro negocio de la zona, la zona cuenta lo mismo que su lista.
    expect(
      countByPlaza(applyFilters(propio, createSearchIndex(propio), EMPTY_FILTERS), pines),
    ).toEqual(
      new Map([
        ['pin-banco-ubicado', 1],
        ['plaza-norte', 2],
        ['plaza-sur', 1],
      ]),
    )
  })

  it('cuenta por plaza y por categoría', () => {
    const all = applyFilters(catalog, index, EMPTY_FILTERS)
    expect(countByPlaza(all)).toEqual(
      new Map([
        ['plaza-norte', 3],
        ['plaza-sur', 1],
      ]),
    )
    expect(countByCategory(all, catalog).get('desayunos-y-cafe')).toBe(2)
  })
})

describe('abierto ahora', () => {
  const LUNES_6 = { day: 'mon', minutes: 6 * 60 } as const
  const conHorario = (id: string, franjas: string[]) =>
    makePlace({
      id,
      plazaId: 'plaza-norte',
      giros: ['pizza'],
      hours: { mon: franjas, tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    })
  const propio = buildCatalog(categoriesFixture, plazasFixture, [
    conHorario('abre-temprano', ['06:00-22:00']),
    conHorario('abre-tarde', ['14:00-22:00']),
    makePlace({ id: 'sin-horario', plazaId: 'plaza-norte', giros: ['pizza'] }),
    {
      ...conHorario('en-obra', ['06:00-22:00']),
      cierre: { motivo: 'remodelacion', desde: '2026-10-09' },
    },
  ])
  const indicePropio = createSearchIndex(propio)

  it('deja solo lo que está abierto en ese momento', () => {
    const r = applyFilters(
      propio,
      indicePropio,
      { ...EMPTY_FILTERS, openNowOnly: true },
      new Set(),
      LUNES_6,
    )
    expect(ids(r)).toEqual(['abre-temprano'])
  })

  it('deja fuera los que no publican horario, porque de esos no se sabe', () => {
    const r = applyFilters(
      propio,
      indicePropio,
      { ...EMPTY_FILTERS, openNowOnly: true },
      new Set(),
      LUNES_6,
    )
    expect(ids(r)).not.toContain('sin-horario')
  })

  it('deja fuera un local en obra aunque su horario diga que abre', () => {
    // Es la razón de que el filtro pregunte por el estado del lugar y no por su horario a secas.
    const r = applyFilters(
      propio,
      indicePropio,
      { ...EMPTY_FILTERS, openNowOnly: true },
      new Set(),
      LUNES_6,
    )
    expect(ids(r)).not.toContain('en-obra')
  })

  it('sin el filtro puesto, el horario no quita a nadie, ni siquiera al que está en obra', () => {
    // Cerrado temporalmente no es estar dado de baja: quien lo busque por su nombre lo encuentra, y
    // al abrir la ficha lee por qué está cerrado.
    const r = applyFilters(propio, indicePropio, EMPTY_FILTERS, new Set(), LUNES_6)
    expect(ids(r)).toHaveLength(4)
    expect(ids(r)).toContain('en-obra')
  })

  it('sin saber la hora no se afirma que algo esté abierto', () => {
    // Si quien llama no pasa el momento, el filtro no puede decidir y no deja pasar a nadie. Es
    // preferible una lista vacía a una lista que afirma algo que no se comprobó.
    const r = applyFilters(propio, indicePropio, { ...EMPTY_FILTERS, openNowOnly: true })
    expect(ids(r)).toEqual([])
  })

  it('cuenta como filtro activo, así que aparece el resumen y el botón de limpiar', () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, openNowOnly: true })).toBe(true)
  })
})
