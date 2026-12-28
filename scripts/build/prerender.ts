/**
 * Una página real por ruta y por idioma, con sus propios metadatos. Más `sitemap.xml` y `robots.txt`.
 *
 * Es lo que hace posible el SEO y las vistas previas al compartir. El motivo es tajante: los robots
 * de Google, WhatsApp o Facebook **no ejecutan JavaScript**, así que leen el HTML tal cual llega del
 * servidor. Con una sola página para todo el sitio, cada enlace compartido mostraba el título y la
 * imagen de la portada, daba igual el lugar.
 *
 * Nada de esto se escribe a mano. Las páginas se derivan de `data/commercial/*.json` en cada
 * compilación, así que añadir un local, cambiarle el nombre o ponerle una foto se refleja solo en la
 * siguiente publicación.
 *
 * Desde la v4.16 cada página trae además su **contenido escrito** dentro de `<div id="root">`: el
 * nombre, los giros, la dirección, el horario, el contacto y enlaces de verdad a la zona y a los
 * locales vecinos (ver contenido.ts). Antes el cuerpo eran 193 bytes iguales en las 234, así que un
 * rastreador veía páginas vacías y sin enlaces entre ellas. React lo sustituye al montar.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import { esPunto } from '../../src/data/puntos.ts'
import { enCompleto as en, esCompleto as es } from '../../src/i18n/completo.ts'
import {
  etiquetaDeCategoria,
  etiquetaDeGiro,
  lista,
  type Traductor,
} from '../../src/lib/categorias.ts'
import { direccionDeLocal } from '../../src/lib/direccion.ts'
import { partirEnMedianoche } from '../../src/lib/hours.ts'
import { whatsappUrl } from '../../src/lib/maps-url.ts'
import { tituloDeCategoria } from '../../src/lib/titulo-categoria.ts'
import { buildPath, deZona, INFO_TOPICS, type InfoTopic } from '../../src/lib/url-state.ts'
import type { Category, Place, Plaza, Sector } from '../../src/types/domain.ts'
import { CSS_CARGADOR, CSS_SIN_JS, htmlCargador } from './cargador.ts'
import { categoriasDe, conCantidad, lugaresPorCategoria } from './categorias.ts'
import { contenidoDeLista, contenidoDeLugar } from './contenido.ts'
import { descripcionDeFicha, lugarDe, repetidos } from './metadatos.ts'
import { robotsTxt } from './robots.ts'
import { SEO_SECTOR } from './seo-sector.ts'
import { descripcionDeZona } from './seo-zona.ts'
import { bloque, listado, negocio, ruta, sitio } from './structured-data.ts'
import { repartirVecinos } from './vecinos.ts'

type Locale = 'es' | 'en'
const LOCALES: Locale[] = ['es', 'en']
const CATALOGS = { es, en }

/** Una página lógica: la misma en los dos idiomas, para poder enlazarlas con `hreflang`. */
interface Page {
  /** Ruta con base, tal como la escribe la aplicación. */
  href: string
  title: string
  description: string
  /** Imagen de vista previa, con base. Es la misma en todas las páginas y en los dos idiomas. */
  image: string
  /** Datos estructurados de esta página, ya con URLs absolutas. Las de información no llevan. */
  jsonLd?: Record<string, unknown>
  /** Lo que acompaña a `jsonLd` en el mismo bloque: el nombre del sitio o la ruta de navegación. */
  masDatos?: Record<string, unknown>
  /**
   * El contenido escrito que va dentro de `<div id="root">`, antes de que arranque la aplicación.
   * React lo sustituye al montar (ver scripts/build/contenido.ts).
   */
  contenido?: string
  /**
   * Cuándo cambió de verdad el contenido de esta página, para el `lastmod` del sitemap.
   *
   * Sin esto, todas las URL llevaban la fecha del build, así que cada publicación le decía a Google
   * que las 234 páginas habían cambiado ese día. Google usa `lastmod` para decidir qué vale la pena
   * volver a rastrear, y cuando lo comprueba y no ha cambiado nada, deja de creerlo. Una fecha falsa
   * en todas las páginas es peor que ninguna fecha.
   *
   * Las fichas usan la última verificación de sus datos y las zonas la más reciente de sus locales.
   * Las de información y la portada no llevan: cambian con el código, no con el catálogo, y el
   * `lastmod` es opcional.
   */
  lastmod?: string
}

const text = (value: unknown, locale: Locale): string => {
  if (typeof value === 'string') return value
  const localized = value as { es: string; en?: string } | null
  if (!localized) return ''
  return (locale === 'en' ? localized.en : undefined) ?? localized.es
}

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '')

/** Meta description: una sola frase, sin cortar a media palabra. */
const trim = (value: string, max = 160): string => {
  const flat = value.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Orden de la semana tal como se lee, no como lo guarda el JSON. */
const DIAS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

/**
 * Los enlaces de contacto de un local, en el orden en que sirven.
 *
 * Solo los que existen: un local sin Instagram no debe mostrar un renglón vacío, y un enlace muerto
 * es peor que no tener enlace.
 */
function contactoDe(place: Place): { texto: string; href: string }[] {
  const enlaces: { texto: string; href: string }[] = []
  if (place.phone) enlaces.push({ texto: place.phone, href: `tel:${place.phone}` })
  if (place.googleMapsUri) enlaces.push({ texto: 'Google Maps', href: place.googleMapsUri })
  const redes: [keyof NonNullable<Place['links']>, string][] = [
    ['website', 'Sitio web'],
    ['instagram', 'Instagram'],
    ['facebook', 'Facebook'],
    ['tiktok', 'TikTok'],
    ['whatsapp', 'WhatsApp'],
    ['uberEats', 'Uber Eats'],
    ['rappi', 'Rappi'],
    ['didiFood', 'DiDi Food'],
  ]
  for (const [clave, nombre] of redes) {
    const url = place.links?.[clave]
    // `whatsapp` es un teléfono (E.164), no una URL: sin pasarlo por `wa.me` el enlace salía relativo.
    if (url) enlaces.push({ texto: nombre, href: clave === 'whatsapp' ? whatsappUrl(url) : url })
  }
  return enlaces
}

/**
 * "9 de octubre de 2026" / "9 October 2026".
 *
 * Se parte a mano en lugar de `new Date(fecha)`: una fecha sin hora se lee en UTC, y en Querétaro
 * eso es el día anterior. El mismo cuidado que en la ficha.
 */
const fechaLarga = (fecha: string, locale: Locale): string => {
  const [year, month, day] = fecha.split('-').map(Number)
  if (!year || !month || !day) return fecha
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, day),
  )
}

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface Dataset {
  /** Ausente en un archivo anterior a los sectores: equivale a "sin sectores". */
  sectors?: Sector[]
  categories: Category[]
  plazas: Plaza[]
  places: Place[]
}

export function pagesFor(
  locale: Locale,
  data: Dataset,
  base: string,
  absolute: (href: string) => string,
): Page[] {
  const copy = CATALOGS[locale]
  const traducir: Traductor = (clave, vars) => fill(copy[clave], vars ?? {})
  // Una imagen social por idioma, igual en todas las páginas de ese idioma (public/og-image.png y og-image-en.png): lleva escrito el
  // texto de la marca en su idioma, así que una ficha en inglés no se comparte con una imagen en español.
  const image = `${base}${locale === 'en' ? 'og-image-en.png' : 'og-image.png'}`
  const giroLabel = new Map<string, string>()
  // En prosa, un giro que es solo el adjetivo se lee completo ("Comida Italiana").
  const giroLargo = new Map<string, string>()
  const categoryOfGiro = new Map<string, Category>()
  for (const category of data.categories) {
    for (const giro of category.giros) {
      giroLabel.set(giro.id, text(giro.label, locale))
      giroLargo.set(giro.id, etiquetaDeGiro(giro, locale, traducir))
      categoryOfGiro.set(giro.id, category)
    }
  }
  const plazaById = new Map(data.plazas.map((plaza) => [plaza.id, plaza]))
  /** Un local en una lista sin JavaScript, con su zona entre paréntesis. Un punto de interés no es una zona. */
  const enLista = (place: Place): string => {
    const zona = plazaById.get(place.plazaId)
    return zona && !esPunto(zona) ? `${place.name} (${text(zona.name, locale)})` : place.name
  }
  // Un local oculto no sale en listas, cuentas, fichas ni sitemap. (Que su zona esté oculta es otra cosa:
  // la ficha desaparece, pero el local sigue contando en su categoría.)
  const visibles = data.places.filter((place) => place.active)
  const route = (state: Partial<Parameters<typeof buildPath>[0]>) =>
    buildPath(
      {
        locale,
        plazaSlug: null,
        placeSlug: null,
        categorySlug: null,
        sectorSlug: null,
        infoTopic: null,
        ...state,
      },
      base,
    )
  // Un punto de interés no tiene página de zona ni sale en ninguna lista de zonas.
  const activePlazas = data.plazas.filter((plaza) => plaza.active && !esPunto(plaza))

  /*
   * Cada categoría con algún local tiene su página (`/categoria/x`), y las desde donde se llega a ella
   * son un enlace de verdad en el HTML servido: la portada, cada zona y cada ficha. Sin esos enlaces
   * serían páginas huérfanas, que es lo que el sitemap solo no arregla.
   */
  const porCategoria = lugaresPorCategoria(visibles, categoryOfGiro)
  const categoriasConPagina = data.categories.filter(
    (categoria) => (porCategoria.get(categoria.id)?.length ?? 0) > 0,
  )
  const sectoresConLocales = [...(data.sectors ?? [])]
    .sort((a, b) => a.order - b.order)
    .filter((sector) => categoriasConPagina.some((categoria) => categoria.sectorId === sector.id))
  const sectoresConPagina = sectoresConLocales.length >= 2 ? sectoresConLocales : []
  const enlaceDeSector = (sector: Sector) => ({
    texto: text(sector.label, locale),
    href: route({ sectorSlug: sector.slug[locale] }),
  })
  const enlaceDeCategoria = (categoria: Category) => ({
    texto: text(categoria.label, locale),
    href: route({ categorySlug: categoria.slug[locale] }),
  })

  const portada = { name: copy['app.name'], url: absolute(route({})) }
  /** La ruta de una página que cuelga de la portada. */
  const desdePortada = (name: string, href: string) =>
    ruta([portada, { name, url: absolute(href) }])

  const INFO: Record<
    InfoTopic,
    { title: keyof typeof es; lead: keyof typeof es; body?: (keyof typeof es)[] }
  > = {
    acerca: { title: 'about.title', lead: 'about.aboutLead', body: ['about.aboutBody'] },
    /*
     * Privacidad lleva varios párrafos porque desde la v4.18 también son los términos de uso, y el
     * argumento de la página vale igual para ellos: unos términos que solo existen si se ejecuta
     * JavaScript no se pueden citar ni archivar.
     */
    privacidad: {
      title: 'about.privacyTitle',
      lead: 'about.privacyLead',
      body: [
        'about.privacyBody',
        'about.termsWhat',
        'about.termsData',
        'about.termsFix',
        'about.termsContent',
      ],
    },
    sugerir: {
      title: 'about.contribute',
      lead: 'about.contributeLead',
      body: ['about.contributeBody'],
    },
    // En la aplicación es una ventana de seis pasos; aquí van las mismas preguntas y respuestas, escritas.
    tutorial: {
      title: 'about.tutorialTitle',
      lead: 'about.tutorialLead',
      body: ([1, 2, 3, 4, 5, 6] as const).flatMap(
        (paso) => [`onboarding.step${paso}.title`, `onboarding.step${paso}.body`] as const,
      ),
    },
  }
  const pages: Page[] = [
    {
      href: route({}),
      // La raíz del dominio, en los dos idiomas: Google admite un solo nombre por sitio.
      masDatos: sitio(copy['app.name'], absolute(base)),
      title: copy['seo.home.title'],
      description: copy['seo.home.description'],
      image,
      // La portada lista sus zonas, que es su contenido real. Listar aquí los 101 locales sería
      // repetir en la raíz lo que cada zona ya dice de los suyos.
      jsonLd: listado(
        copy['seo.home.title'],
        activePlazas.map((plaza) => ({
          name: text(plaza.name, locale),
          url: absolute(route(deZona(plaza))),
        })),
      ),
      contenido: contenidoDeLista({
        nombre: `${copy['app.name']} · ${copy['app.tagline']}`,
        descripcion: trim(copy['seo.home.description'], 400),
        tituloLista: copy['seo.zones'],
        enlaces: activePlazas.map((plaza) => ({
          texto: text(plaza.name, locale),
          href: route(deZona(plaza)),
        })),
        secciones: [
          ...(sectoresConPagina.length > 0
            ? [
                {
                  titulo: SEO_SECTOR[locale].sectores,
                  enlaces: sectoresConPagina.map(enlaceDeSector),
                  sinFragmento: true,
                },
              ]
            : []),
          {
            titulo: copy['seo.categories'],
            enlaces: categoriasConPagina.map(enlaceDeCategoria),
            sinFragmento: true,
          },
          {
            titulo: copy['about.moreLabel'],
            enlaces: INFO_TOPICS.map((topic) => ({
              texto: String(copy[INFO[topic].title]),
              href: route({ infoTopic: topic }),
            })),
            sinFragmento: true,
          },
        ],
      }),
    },
  ]

  /** La verificación más reciente de un grupo de locales, o nada si ninguno la tiene. */
  const masReciente = (lugares: typeof data.places): string | undefined => {
    const fechas = lugares
      .map((lugar) => lugar.verification?.lastVerifiedAt)
      .filter((fecha): fecha is string => typeof fecha === 'string')
    return fechas.length > 0 ? fechas.reduce((a, b) => (a > b ? a : b)) : undefined
  }

  for (const plaza of activePlazas) {
    const name = text(plaza.name, locale)
    const deLaPlaza = visibles.filter((place) => place.plazaId === plaza.id)
    pages.push({
      href: route(deZona(plaza)),
      masDatos: desdePortada(name, route(deZona(plaza))),
      lastmod: masReciente(deLaPlaza),
      image,
      title: fill(copy['seo.title.plaza'], { name }),
      description: trim(
        descripcionDeZona(text(plaza.description, locale), deLaPlaza.length, locale) ||
          fill(copy['seo.plaza.fallback'], { name }),
      ),
      jsonLd: listado(
        name,
        deLaPlaza.map((place) => ({
          name: place.name,
          url: absolute(route({ placeSlug: place.slug })),
        })),
      ),
      contenido: contenidoDeLista({
        nombre: name,
        descripcion: text(plaza.description, locale) || plaza.address || undefined,
        tituloLista: copy['seo.whatsHere'],
        enlaces: deLaPlaza.map((place) => ({
          texto: place.name,
          href: route({ placeSlug: place.slug }),
        })),
        secciones: [
          {
            titulo: copy['seo.categories'],
            enlaces: data.categories
              .filter((categoria) =>
                deLaPlaza.some((place) =>
                  categoriasDe(place, categoryOfGiro).some((otra) => otra.id === categoria.id),
                ),
              )
              .map(enlaceDeCategoria),
            sinFragmento: true,
          },
        ],
        volver: { texto: copy['seo.backHome'], href: route({}) },
      }),
    })
  }

  /*
   * Una página por cada categoría que tiene al menos un local, y todas se ofrecen a los buscadores.
   * Una que se queda sin locales deja de tener página (esa dirección pasa a dar 404).
   */
  for (const categoria of categoriasConPagina) {
    const lugares = porCategoria.get(categoria.id) ?? []
    const traducir: Traductor = (clave, vars) => fill(copy[clave], vars ?? {})
    const etiqueta = etiquetaDeCategoria(categoria, locale, traducir)
    const name = fill(copy['seo.category.name'], { label: etiqueta })
    const zonas = activePlazas.filter((plaza) =>
      lugares.some((place) => place.plazaId === plaza.id),
    )
    // La descripción dice el nombre de la categoría y cuántos lugares hay. "Con horarios" solo si alguna ficha
    // enseña uno: la de un parque no lo muestra y la de un local sin horario cargado tampoco.
    const conHorario = lugares.some(
      (place) => place.hours && plazaById.get(place.plazaId)?.clase !== 'parque',
    )
    const plantilla = conHorario
      ? copy['seo.category.description']
      : copy['seo.category.descriptionSinHorario']
    const resumen = fill(conCantidad(plantilla, lugares.length, locale), {
      nombre: etiqueta,
    })
    const titulo = tituloDeCategoria(categoria, locale, traducir)
    // Con página de sector, la categoría cuelga de él: es el enlace que lleva rastreadores a esa página.
    const sector = sectoresConPagina.find((otro) => otro.id === categoria.sectorId)
    const hrefCategoria = route({ categorySlug: categoria.slug[locale] })
    pages.push({
      href: hrefCategoria,
      masDatos: sector
        ? ruta([
            portada,
            {
              name: text(sector.label, locale),
              url: absolute(route({ sectorSlug: sector.slug[locale] })),
            },
            { name: etiqueta, url: absolute(hrefCategoria) },
          ])
        : desdePortada(etiqueta, hrefCategoria),
      lastmod: masReciente(lugares),
      image,
      title: titulo,
      // Solo lo que dicen los datos: cuántos y en cuántas zonas. Nada de "abierto ahora".
      description: trim(resumen),
      jsonLd: listado(
        name,
        lugares.map((place) => ({
          name: place.name,
          url: absolute(route({ placeSlug: place.slug })),
        })),
      ),
      contenido: contenidoDeLista({
        nombre: name,
        descripcion: resumen,
        tituloLista: copy['seo.category.places'],
        enlaces: lugares.map((place) => ({
          texto: enLista(place),
          href: route({ placeSlug: place.slug }),
        })),
        secciones: [
          {
            titulo: copy['seo.category.zones'],
            enlaces: zonas.map((plaza) => ({
              texto: text(plaza.name, locale),
              href: route(deZona(plaza)),
            })),
          },
          {
            titulo: SEO_SECTOR[locale].sector,
            enlaces: sector ? [enlaceDeSector(sector)] : [],
            sinFragmento: true,
          },
        ],
        volver: { texto: copy['seo.backHome'], href: route({}) },
      }),
    })
  }

  /*
   * Una página por sector, solo cuando la barra lo ofrece (dos o más sectores con locales). Lo que dice es
   * lo que los datos saben: cuántos lugares, qué categorías, en qué zonas. Sin "los mejores".
   */
  for (const sector of sectoresConPagina) {
    const categorias = categoriasConPagina.filter((categoria) => categoria.sectorId === sector.id)
    const ids = new Set(categorias.map((categoria) => categoria.id))
    const lugares = visibles.filter((place) =>
      categoriasDe(place, categoryOfGiro).some((categoria) => ids.has(categoria.id)),
    )
    const etiqueta = text(sector.label, locale)
    const name = fill(SEO_SECTOR[locale].nombre, { label: etiqueta })
    // El mismo nombre que la página de la categoría ("Comida Mexicana", no "Mexicana").
    const nombres = categorias.map((categoria) => etiquetaDeCategoria(categoria, locale, traducir))
    const zonas = activePlazas.filter((plaza) =>
      lugares.some((place) => place.plazaId === plaza.id),
    )
    // Tres categorías y "y más": con la lista entera la descripción se cortaba antes de decir qué ofrece la página.
    // Si una de las nombradas lleva coma ("Yoga, Pilates y Barre"), se separan con punto y coma para que no parezcan cuatro.
    const nombradas = nombres.slice(0, 3)
    const conComas = nombradas.some((nombre) => nombre.includes(','))
    const resumenDeCategorias =
      nombres.length > 3
        ? `${nombradas.join(conComas ? '; ' : ', ')} ${SEO_SECTOR[locale].ymas}`
        : conComas
          ? nombradas.join('; ')
          : lista(nombres, locale)
    const resumen = fill(conCantidad(SEO_SECTOR[locale].descripcion, lugares.length, locale), {
      label: etiqueta,
      categorias: resumenDeCategorias,
    })
    pages.push({
      href: route({ sectorSlug: sector.slug[locale] }),
      masDatos: desdePortada(etiqueta, route({ sectorSlug: sector.slug[locale] })),
      lastmod: masReciente(lugares),
      image,
      title: fill(SEO_SECTOR[locale].titulo, { label: etiqueta }),
      description: trim(resumen),
      jsonLd: listado(
        name,
        lugares.map((place) => ({
          name: place.name,
          url: absolute(route({ placeSlug: place.slug })),
        })),
      ),
      contenido: contenidoDeLista({
        nombre: name,
        descripcion: resumen,
        tituloLista: SEO_SECTOR[locale].lugares,
        enlaces: lugares.map((place) => ({
          texto: enLista(place),
          href: route({ placeSlug: place.slug }),
        })),
        secciones: [
          { titulo: copy['seo.categories'], enlaces: categorias.map(enlaceDeCategoria) },
          {
            titulo: copy['seo.category.zones'],
            enlaces: zonas.map((plaza) => ({
              texto: text(plaza.name, locale),
              href: route(deZona(plaza)),
            })),
          },
        ],
        volver: { texto: copy['seo.backHome'], href: route({}) },
      }),
    })
  }

  /*
   * Los metadatos de todas las fichas se deciden juntos y no de una en una: un título o una descripción
   * solo se puede distinguir de otro mirando la lista entera. Dos locales de una misma cadena
   * ("Starbucks", "Luka") salían con el mismo título y a veces con la misma descripción.
   *
   * Solo los locales activos de plazas activas: un local marcado como oculto en el panel no debe
   * seguir con ficha ni con entrada en el sitemap. El catálogo ya los filtra; el prerender no lo
   * hacía.
   */
  const fichas = visibles
    .filter((place) => plazaById.get(place.plazaId)?.active === true)
    .map((place) => {
      const plaza = plazaById.get(place.plazaId)
      const giros = place.giros.map((id) => giroLabel.get(id) ?? id)
      // De un punto de interés no se dice "en tal zona": no está en ninguna.
      const nombrePlaza = plaza && !esPunto(plaza) ? text(plaza.name, locale) : undefined
      return {
        place,
        plaza,
        giros,
        nombrePlaza,
        descripcion: text(place.description, locale),
        // El mismo aviso que abre el cuerpo de la ficha, sin la fecha ni la reapertura: cabe en un fragmento.
        aviso: place.cierre
          ? `${copy['closure.title']}. ${copy[`closure.${place.cierre.motivo}`]}`
          : undefined,
        contexto: {
          /*
           * Todos los giros, no los dos primeros: la descripción enumera lo que el local es, y un
           * tercero ("Crepas" en un italiano) es tan suyo como el primero. La frase se recorta a 160
           * caracteres por el final del texto del negocio, así que la lista no se desborda.
           */
          giros: place.giros.map((id) => giroLargo.get(id) ?? giroLabel.get(id) ?? id),
          // De un punto de interés, su calle: dos del mismo giro sin ella dirían la misma frase.
          lugar: lugarDe(plaza && esPunto(plaza) ? (plaza.address ?? undefined) : nombrePlaza),
          idioma: locale,
          conGiros: copy['seo.place.context'],
          soloLugar: copy['seo.place.contextLugar'],
          conGirosEnZibata: copy['seo.place.contextZibata'],
          soloLugarEnZibata: copy['seo.place.contextLugarZibata'],
        },
      }
    })

  // La zona va en el título solo de los locales cuyo nombre se repite: es lo que los distingue.
  const mismoNombre = repetidos(fichas.map((ficha) => ficha.place.name))
  const titulos = fichas.map((ficha, indice) =>
    mismoNombre.has(indice) && ficha.nombrePlaza
      ? fill(copy['seo.title.zone'], { name: ficha.place.name, plaza: ficha.nombrePlaza })
      : fill(copy['seo.title'], { name: ficha.place.name }),
  )

  const componer = (ficha: (typeof fichas)[number]): string =>
    descripcionDeFicha({
      descripcion: ficha.descripcion,
      nombre: ficha.place.name,
      contexto: ficha.contexto,
      aviso: ficha.aviso,
    })
  const descripciones = fichas.map(componer)

  // A qué locales enlaza cada ficha: el mismo bloque de siempre, repartido entre todos (ver vecinos.ts).
  const placeById = new Map(visibles.map((place) => [place.id, place]))
  const vecinosDe = repartirVecinos(
    visibles.map((place) => ({
      id: place.id,
      plazaId: place.plazaId,
      categorias: [
        ...new Set(
          [...place.giros].flatMap((giro) => {
            const categoria = categoryOfGiro.get(giro)
            return categoria ? [categoria.id] : []
          }),
        ),
      ],
    })),
  )

  fichas.forEach(({ place, plaza, giros }, indice) => {
    // El horario del cuerpo sin JavaScript se parte igual que el de la ficha; el JSON-LD lleva el dato tal cual.
    const horario = place.hours ? partirEnMedianoche(place.hours) : null
    // La misma dirección para el marcado y para el cuerpo sin JavaScript (ver src/lib/direccion.ts).
    const direccion = direccionDeLocal(plaza?.address, place.unit, traducir, locale)
    // Un punto de interés y una zona inactiva no tienen página: su ficha cuelga de la portada.
    const zona = plaza?.active && !esPunto(plaza) ? plaza : undefined
    const antes = zona
      ? { name: text(zona.name, locale), url: absolute(route(deZona(zona))) }
      : portada
    pages.push({
      href: route({ placeSlug: place.slug }),
      masDatos: ruta([
        antes,
        { name: place.name, url: absolute(route({ placeSlug: place.slug })) },
      ]),
      // La última vez que el dato cambió de verdad: la verificación o, si es más reciente, el cierre.
      lastmod: [place.verification?.lastVerifiedAt, place.cierre?.desde]
        .filter((fecha): fecha is string => typeof fecha === 'string')
        .sort()
        .at(-1),
      title: titulos[indice] ?? '',
      description: descripciones[indice] ?? '',
      image,
      jsonLd: negocio({
        place,
        plaza,
        category: categoryOfGiro.get(place.giros[0] ?? ''),
        giros,
        url: absolute(route({ placeSlug: place.slug })),
        plazaUrl: plaza?.active && !esPunto(plaza) ? absolute(route(deZona(plaza))) : undefined,
        image: absolute(image),
        direccion,
        locale,
      }),
      contenido: contenidoDeLugar({
        nombre: place.name,
        aviso: place.cierre
          ? [
              `${copy['closure.title']}.`,
              copy[`closure.${place.cierre.motivo}`],
              fill(copy['closure.since'], { date: fechaLarga(place.cierre.desde, locale) }),
              copy['closure.noReturn'],
            ].join(' ')
          : undefined,
        /*
         * El cuerpo servido sin JavaScript también lee los giros completos y unidos como una lista
         * ("Comida Italiana y Pizza"): es la primera línea que ve un rastreador y no puede decir menos
         * que la descripción.
         */
        giros: lista(
          place.giros.map((id) => giroLargo.get(id) ?? giroLabel.get(id) ?? id),
          locale,
        ),
        plaza:
          plaza?.active && !esPunto(plaza)
            ? { texto: text(plaza.name, locale), href: route(deZona(plaza)) }
            : undefined,
        direccion: direccion ?? undefined,
        descripcion: text(place.description, locale) || undefined,
        // La ficha de un parque no enseña horario, y el cuerpo sin JavaScript dice lo mismo.
        dias:
          plaza?.clase === 'parque'
            ? []
            : DIAS.map((dia) => ({
                dia: copy[`day.${dia}`],
                franjas: horario?.[dia] ?? [],
                cerrado: copy['hours.closedAllDay'],
              })).filter((dia) => dia.franjas.length > 0 || place.hours),
        tituloHorario: copy['place.hours'],
        contacto: contactoDe(place),
        tituloContacto: copy['place.contact'],
        vecinos: (vecinosDe.get(place.id) ?? []).flatMap((id) => {
          const otro = placeById.get(id)
          return otro ? [{ texto: otro.name, href: route({ placeSlug: otro.slug }) }] : []
        }),
        tituloVecinos: fill(copy['seo.nearby'], {
          plaza: plaza && !esPunto(plaza) ? text(plaza.name, locale) : 'Zibatá',
        }),
        categorias: {
          titulo: copy['seo.categories'],
          enlaces: categoriasDe(place, categoryOfGiro).map(enlaceDeCategoria),
          sinFragmento: true,
        },
        sectores: {
          titulo: SEO_SECTOR[locale].sector,
          enlaces: sectoresConPagina
            .filter((sector) =>
              categoriasDe(place, categoryOfGiro).some(
                (categoria) => categoria.sectorId === sector.id,
              ),
            )
            .map(enlaceDeSector),
          sinFragmento: true,
        },
        volver: { texto: copy['seo.backHome'], href: route({}) },
      }),
    })
  })

  for (const topic of INFO_TOPICS) {
    const keys = INFO[topic]
    pages.push({
      href: route({ infoTopic: topic }),
      title: fill(copy['seo.title'], { name: String(copy[keys.title]) }),
      description: trim(String(copy[keys.lead])),
      image,
      /*
       * El texto de estas páginas también va escrito. Importa sobre todo en privacidad: una política
       * que solo existe si se ejecuta JavaScript no se puede citar ni archivar.
       */
      contenido: contenidoDeLista({
        nombre: String(copy[keys.title]),
        descripcion: [
          String(copy[keys.lead]),
          ...(keys.body ?? []).map((clave) => String(copy[clave])),
        ].filter(Boolean),
        tituloLista: copy['about.moreLabel'],
        enlaces: INFO_TOPICS.filter((otro) => otro !== topic).map((otro) => ({
          texto: String(copy[INFO[otro].title]),
          href: route({ infoTopic: otro }),
        })),
        volver: { texto: copy['seo.backHome'], href: route({}) },
      }),
    })
  }
  return pages
}

/**
 * Localiza una etiqueta del `<head>` por uno de sus atributos.
 *
 * `\s+` y no un espacio literal: el `index.html` de origen está formateado, y las etiquetas largas
 * llevan sus atributos en líneas aparte. Un patrón escrito con un solo espacio no las encontraba, no
 * reemplazaba nada y `setTag` caía en su rama de "no estaba", así que cada página terminaba con dos
 * descripciones: la general de la portada y la suya. Salió publicado en las 232 de la v4.6.0.
 */
export const metaTag = (atributo: string, valor: string): RegExp =>
  new RegExp(`<meta\\s+${atributo}="${valor}"[^>]*/>`)

/** Reemplaza una etiqueta existente en el HTML, o la añade antes de `</head>` si no estaba. */
export function setTag(html: string, pattern: RegExp, tag: string): string {
  return pattern.test(html)
    ? html.replace(pattern, literal(tag))
    : html.replace('</head>', literal(`  ${tag}\n  </head>`))
}

/**
 * Un reemplazo que se inserta tal cual. `String.replace` con una cadena interpreta `$&`, `$'`, `` $` `` y
 * `$$` en el texto nuevo, y los datos del catálogo (nombres, descripciones) llegan hasta aquí sin que
 * `escapeHtml` los toque: un `$'` en una descripción habría pegado media plantilla dentro de la
 * página. Pasar una función evita toda esa sintaxis.
 */
export const literal = (texto: string) => () => texto

/**
 * Ninguna de estas etiquetas puede salir dos veces. Es una comprobación barata sobre algo que ya
 * pasó: un patrón que deja de encajar no rompe nada visible, solo publica metadatos duplicados que
 * nadie mira hasta que un buscador elige la copia equivocada. Aquí rompe el build.
 */
function comprobarUnicas(html: string, href: string): void {
  const unicas: [string, RegExp][] = [
    ['description', /<meta\s+name="description"/g],
    ['og:description', /<meta\s+property="og:description"/g],
    ['og:title', /<meta\s+property="og:title"/g],
    ['og:url', /<meta\s+property="og:url"/g],
    ['og:image', /<meta\s+property="og:image"\s/g],
    ['canonical', /<link\s+rel="canonical"/g],
    ['robots', /<meta\s+name="robots"/g],
    ['title', /<title>/g],
  ]
  for (const [nombre, patron] of unicas) {
    const veces = html.match(patron)?.length ?? 0
    if (veces > 1) throw new Error(`${href}: "${nombre}" aparece ${veces} veces en el head`)
  }
}

export function prerender(options: { base: string; siteUrl?: string }): Plugin {
  const { base, siteUrl } = options
  return {
    name: 'zibata-prerender',
    apply: 'build',
    // `writeBundle` y no `generateBundle`: aquí el index.html ya está escrito en disco con todo lo
    // que le añaden los demás plugins (CSP, Open Graph), y es la plantilla de la que salen las demás.
    writeBundle(output) {
      const dist = output.dir ?? 'dist'
      const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
      const data: Dataset = {
        ...(() => {
          const archivo = read<{ sectors?: Sector[]; categories: Category[] }>(
            'data/commercial/categories.json',
          )
          return { sectors: archivo.sectors, categories: archivo.categories }
        })(),
        plazas: read<{ plazas: Plaza[] }>('data/commercial/plazas.json').plazas,
        places: read<{ places: Place[] }>('data/commercial/places.json').places,
      }
      const template = readFileSync(join(dist, 'index.html'), 'utf8')
      // `href` ya lleva la base, y `siteUrl` es la raíz pública del despliegue, que también la
      // lleva (así la usan el resto de plugins). Si no se quitara antes de resolver, un sitio en
      // subdirectorio escribiría la base dos veces en cada `canonical` y en todo el sitemap.
      const absolute = (href: string) => {
        if (!siteUrl) return href
        const relative = href.startsWith(base) ? href.slice(base.length) : href.replace(/^\//, '')
        return new URL(relative, siteUrl).href
      }
      const byLocale = new Map(LOCALES.map((l) => [l, pagesFor(l, data, base, absolute)] as const))

      const written: { href: string; lastmod?: string }[] = []
      for (const locale of LOCALES) {
        const pages = byLocale.get(locale) ?? []
        pages.forEach((page, index) => {
          // La misma página en el otro idioma ocupa la misma posición: las listas se generan con el
          // mismo recorrido. De ahí salen las `hreflang` sin tener que emparejar por ruta.
          const alternates = LOCALES.map((other) => {
            const twin = byLocale.get(other)?.[index]
            return twin
              ? `<link rel="alternate" hreflang="${other}" href="${escapeHtml(absolute(twin.href))}" />`
              : ''
          })
          const spanish = byLocale.get('es')?.[index]
          if (spanish) {
            alternates.push(
              `<link rel="alternate" hreflang="x-default" href="${escapeHtml(absolute(spanish.href))}" />`,
            )
          }

          let html = template
            .replace('<html lang="es">', `<html lang="${locale}">`)
            .replace(/<title>[^<]*<\/title>/, literal(`<title>${escapeHtml(page.title)}</title>`))
          html = setTag(
            html,
            metaTag('name', 'description'),
            `<meta name="description" content="${escapeHtml(page.description)}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:title'),
            `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:description'),
            `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:url'),
            `<meta property="og:url" content="${escapeHtml(absolute(page.href))}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:locale'),
            `<meta property="og:locale" content="${locale === 'en' ? 'en_US' : 'es_MX'}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:image'),
            `<meta property="og:image" content="${escapeHtml(absolute(page.image))}" />`,
          )
          html = setTag(
            html,
            metaTag('property', 'og:image:alt'),
            `<meta property="og:image:alt" content="${escapeHtml(String(CATALOGS[locale]['seo.imageAlt']))}" />`,
          )
          html = setTag(
            html,
            /<link\s+rel="canonical"[^>]*\/>/,
            `<link rel="canonical" href="${escapeHtml(absolute(page.href))}" />`,
          )
          html = html.replace(
            '</head>',
            literal(`  ${alternates.filter(Boolean).join('\n  ')}\n  </head>`),
          )
          if (page.jsonLd) {
            const datos = page.masDatos ? [page.jsonLd, page.masDatos] : page.jsonLd
            html = html.replace('</head>', literal(`  ${bloque(datos)}\n  </head>`))
          }
          /*
           * El cargador va con su CSS en línea y antes del artículo. Sin JavaScript, se esconde y
           * queda el artículo; con JavaScript, lo cubre hasta que React monta y vacía `#root`.
           */
          html = html.replace(
            '</head>',
            literal(
              `  <style>${CSS_CARGADOR}</style>\n  <noscript><style>${CSS_SIN_JS}</style></noscript>\n  </head>`,
            ),
          )
          html = html.replace(
            '<div id="root"></div>',
            literal(`<div id="root">${htmlCargador(locale)}${page.contenido ?? ''}</div>`),
          )
          comprobarUnicas(html, page.href)

          // Archivos planos (`es/lugar/tomassa.html`) y no carpetas con índice: así `/es/lugar/tomassa`
          // se sirve directo, mientras que una carpeta obligaría a redirigir a `/es/lugar/tomassa/`.
          // Un salto extra en cada enlace compartido, y una URL canónica distinta de la que se
          // comparte.
          const relative = page.href.slice(base.length)
          const file = join(dist, `${relative}.html`)
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, html)
          // La raíz (`/`) la redirige el Worker a `/es`. Donde no hay Worker (una vista previa, un
          // subdirectorio) sirve la misma portada, con el canónico en `/es`: no cuenta como otra página.
          if (relative === 'es') writeFileSync(join(dist, 'index.html'), html)
          written.push({ href: page.href, lastmod: page.lastmod })
        })
      }

      const urls = written
        .map((pagina) => {
          const loc = `<loc>${escapeHtml(absolute(pagina.href))}</loc>`
          // Sin `lastmod` cuando no se sabe. Es opcional en el formato, y omitirlo dice la verdad.
          const fecha = pagina.lastmod ? `<lastmod>${pagina.lastmod}</lastmod>` : ''
          return `  <url>${loc}${fecha}</url>`
        })
        .join('\n')
      writeFileSync(
        join(dist, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      )
      writeFileSync(
        join(dist, 'robots.txt'),
        robotsTxt(base, siteUrl ? new URL('sitemap.xml', siteUrl).href : undefined),
      )
      console.log(`✓ prerenderizado: ${written.length} páginas, sitemap y robots.txt`)
    },
  }
}
