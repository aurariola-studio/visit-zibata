// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { SEO_SECTOR } from '../../scripts/build/seo-sector.ts'
import { catalogFixture } from '../test/fixtures.ts'
import type { Sector } from '../types/domain.ts'
import { encabezadoDe, tituloDe } from './encabezado.ts'

const sector: Sector = {
  id: 'sector-de-prueba',
  slug: { es: 'sector-de-prueba', en: 'test-sector' },
  label: { es: 'Sector de Prueba', en: 'Test Sector' },
  icon: 'utensils',
  order: 1,
}
const base = catalogFixture()
const catalogo = { ...base, sectorById: new Map([[sector.id, sector]]) }
const vacio = {
  infoTopic: null,
  selectedPlaceId: null,
  selectedPlazaId: null,
  activeCategoryId: null,
  activeSectorId: sector.id,
}

/*
 * Una página de sector se sirve con un título y un `h1` propios, y la app los recalcula al tomar el control.
 * Sin esta rama caían en el de la portada y las diez páginas de sector acababan, ya renderizadas, con el
 * mismo título y el mismo `h1` que `/es`: Google indexa el DOM renderizado.
 */
describe('una página de sector, ya con la app en marcha', () => {
  it('el título es el que escribe el build (seo-sector.ts)', () => {
    expect(tituloDe(vacio, catalogo)).toBe(SEO_SECTOR.es.titulo.replace('{label}', sector.label.es))
  })

  it('el h1 es el nombre del sector, el mismo que el build', () => {
    expect(encabezadoDe(vacio, catalogo)).toBe(
      SEO_SECTOR.es.nombre.replace('{label}', sector.label.es),
    )
  })

  it('no se parece al de la portada', () => {
    expect(tituloDe(vacio, catalogo)).not.toBe(
      tituloDe({ ...vacio, activeSectorId: null }, catalogo),
    )
    expect(encabezadoDe(vacio, catalogo)).not.toBe(
      encabezadoDe({ ...vacio, activeSectorId: null }, catalogo),
    )
  })

  it('una categoría elegida dentro del sector manda sobre el sector', () => {
    const categoria = catalogo.categories[0]
    expect(tituloDe({ ...vacio, activeCategoryId: categoria?.id ?? null }, catalogo)).toMatch(
      new RegExp(`^${categoria?.label.es} en Zibatá`),
    )
  })

  it('un sector que el catálogo no conoce cae en la portada, sin romper', () => {
    expect(tituloDe({ ...vacio, activeSectorId: 'no-existe' }, catalogo)).toBe(
      tituloDe({ ...vacio, activeSectorId: null }, catalogo),
    )
  })
})
