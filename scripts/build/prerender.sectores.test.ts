import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Category, Place, Plaza, Sector } from '../../src/types/domain.ts'
import { type Dataset, pagesFor } from './prerender.ts'

/*
 * Las páginas de sector (`/es/sector/x`, `/en/sector/x`). Salen solo cuando la barra de filtros ofrece
 * sectores, es decir con dos o más con locales: con uno solo, su página repetiría la portada. Sin esta
 * página, el enlace de la barra daba 404 al recargar o abrirlo aparte, porque el sitio no tiene reserva SPA.
 */

const leer = <T>(archivo: string): T =>
  JSON.parse(readFileSync(`data/commercial/${archivo}`, 'utf8')) as T
const archivo = leer<{ sectors: Sector[]; categories: Category[] }>('categories.json')
const plazas = leer<{ plazas: Plaza[] }>('plazas.json').plazas
const reales = leer<{ places: Place[] }>('places.json').places

// Un local ficticio de un giro de salud, copiado de uno real para que cumpla el esquema.
const conSalud = (id: string, giro: string): Place => {
  const base = reales.find((place) => place.active) as Place
  return { ...base, id, slug: id, name: `Prueba ${id}`, giros: [giro] }
}

const absoluta = (href: string) => `https://visitzibata.com${href}`
const datos = (places: Place[]): Dataset => ({
  sectors: archivo.sectors,
  categories: archivo.categories,
  plazas,
  places,
})

// Solo los de comida: lo que pasa hoy con un único sector con locales. Un local con un giro de otro
// sector (un café con panadería) también cuenta en ese sector, así que se pide que todos sean de comida.
const soloComida = reales.filter((place) =>
  place.giros.every((giro) => {
    const categoria = archivo.categories.find((c) => c.giros.some((g) => g.id === giro))
    return categoria?.sectorId === 'comida-y-bebida'
  }),
)
const dosSectores = [...soloComida, conSalud('prueba-dentista', 'dentista')]

describe('las páginas de sector', () => {
  it('con un solo sector con locales no hay página de sector', () => {
    const hrefs = pagesFor('es', datos(soloComida), '/', absoluta).map((p) => p.href)
    expect(hrefs.some((href) => href.includes('/sector/'))).toBe(false)
  })

  it.each([
    ['es', '/es/sector/salud', '/es/sector/comida-y-bebida'],
    ['en', '/en/sector/health', '/en/sector/food-and-drink'],
  ] as const)('con dos hay una por sector, en %s', (idioma, salud, comida) => {
    const hrefs = pagesFor(idioma, datos(dosSectores), '/', absoluta).map((p) => p.href)
    expect(hrefs).toContain(salud)
    expect(hrefs).toContain(comida)
  })

  it('las dos lenguas listan las páginas en el mismo orden (de ahí salen las hreflang)', () => {
    const es = pagesFor('es', datos(dosSectores), '/', absoluta)
    const en = pagesFor('en', datos(dosSectores), '/', absoluta)
    expect(en).toHaveLength(es.length)
    const posicion = (paginas: typeof es, parte: string) =>
      paginas.findIndex((p) => p.href.includes(parte))
    expect(posicion(es, '/sector/salud')).toBe(posicion(en, '/sector/health'))
  })

  it('la de Salud dice solo lo que los datos saben y lista solo sus lugares', () => {
    const pagina = pagesFor('es', datos(dosSectores), '/', absoluta).find(
      (p) => p.href === '/es/sector/salud',
    )
    expect(pagina?.title).toBe('Salud en Zibatá · Visit Zibatá')
    expect(pagina?.description).toContain('Dentistas')
    expect(pagina?.description).not.toMatch(/mejor/i)
    // Sin dos puntos ni el recuento de lugares: la descripción dice qué hay y qué trae cada ficha.
    expect(pagina?.description).not.toContain(':')
    expect(pagina?.description).not.toMatch(/lugares de la guía/i)
    expect(pagina?.description).toContain('con horario, contacto y cómo llegar')
    const ld = JSON.stringify(pagina?.jsonLd)
    expect(ld).toContain('prueba-dentista')
    expect(ld).not.toContain(soloComida[0]?.slug ?? 'no-hay')
  })

  it.each([
    ['es', '/es/sector/comida-y-bebida', 'y más, con horarios, contacto y cómo llegar.'],
    [
      'en',
      '/en/sector/food-and-drink',
      'and more, with opening hours, contact details and location.',
    ],
  ] as const)(
    'con muchas categorías nombra tres y "y más", y la descripción cabe entera en %s',
    (idioma, href, cierre) => {
      const pagina = pagesFor(idioma, datos(dosSectores), '/', absoluta).find(
        (p) => p.href === href,
      )
      expect(pagina?.description?.endsWith(cierre)).toBe(true)
      expect(pagina?.description?.length).toBeLessThanOrEqual(160)
      expect(pagina?.description).not.toContain('…')
      expect(pagina?.description).not.toContain(':')
    },
  )

  it.each([
    ['es', '/es/sector/salud', 'Lugares de este sector'],
    ['en', '/en/sector/health', 'Places in this sector'],
  ] as const)(
    'la lista de lugares de un sector no se titula como la de una categoría, en %s',
    (idioma, href, encabezado) => {
      const pagina = pagesFor(idioma, datos(dosSectores), '/', absoluta).find(
        (p) => p.href === href,
      )
      expect(pagina?.contenido).toContain(`<h2>${encabezado}</h2>`)
      expect(pagina?.contenido).not.toMatch(/in this category|de esta categoría/)
    },
  )

  it.each([
    ['es', '/es/categoria/dentistas', '/es/lugar/prueba-dentista', '/es/sector/salud'],
    ['en', '/en/category/dentists', '/en/place/prueba-dentista', '/en/sector/health'],
  ] as const)(
    'la categoría y la ficha enlazan a su sector, y la categoría cuelga de él en las migas, en %s',
    (idioma, categoria, ficha, sector) => {
      const paginas = pagesFor(idioma, datos(dosSectores), '/', absoluta)
      const deCategoria = paginas.find((p) => p.href === categoria)
      const deFicha = paginas.find((p) => p.href === ficha)
      expect(deCategoria?.contenido).toContain(`href="${sector}"`)
      expect(deFicha?.contenido).toContain(`href="${sector}"`)
      const pasos = (deCategoria?.masDatos?.itemListElement ?? []) as { item: string }[]
      expect(pasos.map((paso) => paso.item)).toEqual([
        absoluta(`/${idioma}`),
        absoluta(sector),
        absoluta(categoria),
      ])
    },
  )

  it('con un solo sector con locales no se enlaza a una página que no existe', () => {
    const paginas = pagesFor('es', datos(soloComida), '/', absoluta)
    const categoria = paginas.find((p) => p.href.includes('/categoria/'))
    expect(categoria?.contenido).not.toContain('/sector/')
    const pasos = (categoria?.masDatos?.itemListElement ?? []) as unknown[]
    expect(pasos).toHaveLength(2)
  })

  it('una categoría no promete horarios si ninguna de sus fichas enseña uno', () => {
    const sinHorario: Place = { ...conSalud('prueba-sin-horario', 'dentista'), hours: null }
    const conHorario: Place = {
      ...conSalud('prueba-con-horario', 'dentista'),
      hours: { mon: ['09:00-18:00'] },
    }
    const descripcion = (places: Place[]) =>
      pagesFor('es', datos([...soloComida, ...places]), '/', absoluta).find(
        (p) => p.href === '/es/categoria/dentistas',
      )?.description
    expect(descripcion([sinHorario])).toContain('con contacto y cómo llegar')
    expect(descripcion([sinHorario])).not.toMatch(/horario/)
    expect(descripcion([sinHorario, conHorario])).toContain('con horarios, contacto')
  })

  it.each(['es', 'en'] as const)(
    'una categoría con coma en su nombre no se lee como dos en la lista del sector, en %s',
    (idioma) => {
      const deFitness = archivo.categories.filter((c) => c.sectorId === 'fitness-y-deporte')
      const locales = deFitness.map((c) => conSalud(`prueba-${c.id}`, c.giros[0]?.id ?? ''))
      const sector = archivo.sectors.find((s) => s.id === 'fitness-y-deporte') as Sector
      const pagina = pagesFor(
        idioma,
        datos([...locales, conSalud('prueba-dentista', 'dentista')]),
        '/',
        absoluta,
      ).find((p) => p.href === `/${idioma}/sector/${sector.slug[idioma]}`)
      expect(pagina?.description).toMatch(/; /)
      expect(pagina?.description).toMatch(/Yoga, Pilates (y|&) Barre/)
    },
  )

  it('el sector nombra la categoría como su página: "Comida Mexicana", no "Mexicana"', () => {
    const pagina = pagesFor('es', datos(dosSectores), '/', absoluta).find(
      (p) => p.href === '/es/sector/comida-y-bebida',
    )
    expect(pagina?.description).toContain('Comida Mexicana')
  })

  it('la portada enlaza a los sectores, para que no queden huérfanas', () => {
    const portada = pagesFor('es', datos(dosSectores), '/', absoluta)[0]
    expect(portada?.contenido).toContain('/es/sector/salud')
    expect(portada?.contenido).toContain('Sectores')
  })
})
