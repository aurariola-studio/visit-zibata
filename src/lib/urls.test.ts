import { describe, expect, it } from 'vitest'
import { CLASES_DE_LUGAR } from '../data/puntos.ts'
import { makePlaza } from '../test/fixtures.ts'
import { directionsUrl, plazaDirectionsUrl, telUrl, whatsappUrl } from './maps-url.ts'
import {
  APP_ROUTE,
  buildPath,
  localeFromPath,
  parsePath,
  pathFromLegacyHash,
  rutaDeCategoria,
  SEGMENTOS_DE_ZONA,
  type UrlState,
  vistaDe,
} from './url-state.ts'

describe('Google Maps', () => {
  const plaza = makePlaza({ id: 'plaza-norte', coordinates: { lat: 20.6793, lng: -100.315 } })

  it('sin dirección publicada lleva a las coordenadas de la plaza', () => {
    const url = new URL(plazaDirectionsUrl(plaza))
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/')
    expect(url.searchParams.get('api')).toBe('1')
    expect(url.searchParams.get('destination')).toBe('20.6793,-100.315')
    expect(url.searchParams.has('destination_place_id')).toBe(false)
  })

  it('con dirección lleva a la plaza por nombre, no a un local de dentro', () => {
    const withAddress = makePlaza({
      id: 'plaza-norte',
      name: 'Plaza Norte',
      address: 'Av. Paseo de las Pitahayas 9-B, Zibatá',
      coordinates: { lat: 20.6793, lng: -100.315 },
    })
    const url = new URL(plazaDirectionsUrl(withAddress))
    expect(url.searchParams.get('destination')).toBe(
      'Plaza Norte, Av. Paseo de las Pitahayas 9-B, Zibatá',
    )
  })

  it('genera enlaces de plaza, WhatsApp y teléfono', () => {
    expect(plazaDirectionsUrl(plaza)).toBe(directionsUrl(plaza.coordinates))
    expect(whatsappUrl('+52 442 123 4567')).toBe('https://wa.me/524421234567')
    expect(telUrl('+52 (442) 123-4567')).toBe('tel:+524421234567')
  })

  it('el enlace de WhatsApp Business se deja tal cual, no se convierte en un número', () => {
    const enlace = 'https://api.whatsapp.com/message/ABC123XYZ'
    expect(whatsappUrl(enlace)).toBe(enlace)
  })
})

const VACIO = {
  plazaSlug: null,
  placeSlug: null,
  categorySlug: null,
  sectorSlug: null,
  infoTopic: null,
} satisfies Omit<UrlState, 'locale'>

/** Ninguna prueba usa la raíz: así se detecta cualquier ruta que se escriba sin la base. */
const BASE = '/visit-zibata/'

describe('estado en la URL · árbol español', () => {
  it('interpreta plaza, lugar y categoría', () => {
    expect(parsePath('/visit-zibata/es/zona/paseo-zibata', '?categoria=italiana', BASE)).toEqual({
      ...VACIO,
      locale: 'es',
      plazaSlug: 'paseo-zibata',
      categorySlug: 'italiana',
    })
    expect(parsePath('/visit-zibata/es/lugar/tomassa', '', BASE)).toEqual({
      ...VACIO,
      locale: 'es',
      placeSlug: 'tomassa',
    })
  })

  it('el español lleva su prefijo, y sin él (el formato anterior) se sigue leyendo como español', () => {
    expect(buildPath({ ...VACIO, locale: 'es', placeSlug: 'tomassa' }, BASE)).toBe(
      '/visit-zibata/es/lugar/tomassa',
    )
    expect(localeFromPath('/visit-zibata/es/lugar/tomassa', BASE)).toBe('es')
    expect(localeFromPath('/visit-zibata/en/place/tomassa', BASE)).toBe('en')
    // Sin prefijo no pide ningún idioma: manda el recordado, y el sitio lo lleva a su árbol.
    expect(localeFromPath('/visit-zibata/lugar/tomassa', BASE)).toBeNull()
    expect(parsePath('/visit-zibata/lugar/tomassa', '', BASE)).toEqual(
      parsePath('/visit-zibata/es/lugar/tomassa', '', BASE),
    )
    expect(parsePath('/visit-zibata/zona/condesa', '?categoria=bar', BASE)).toEqual(
      parsePath('/visit-zibata/es/zona/condesa', '?categoria=bar', BASE),
    )
  })

  it('cada página de información tiene su propia ruta', () => {
    expect(parsePath('/visit-zibata/es/info/privacidad', '', BASE).infoTopic).toBe('privacidad')
    expect(parsePath('/visit-zibata/es/info/sugerir', '', BASE).infoTopic).toBe('sugerir')
    // Un tema que no existe no abre nada.
    expect(parsePath('/visit-zibata/es/info/loquesea', '', BASE).infoTopic).toBeNull()
    expect(
      buildPath({ ...VACIO, locale: 'es', plazaSlug: 'condesa', infoTopic: 'acerca' }, BASE),
    ).toBe('/visit-zibata/es/info/acerca')
  })

  it('ignora rutas desconocidas o slugs inválidos', () => {
    const vacio = { ...VACIO, locale: 'es' }
    expect(parsePath('/visit-zibata/', '', BASE)).toEqual(vacio)
    expect(parsePath('/visit-zibata/es', '', BASE)).toEqual(vacio)
    expect(parsePath('/visit-zibata/es/zona/<script>', '', BASE)).toEqual(vacio)
    expect(parsePath('/visit-zibata/es/otra/cosa', '?categoria=A B', BASE)).toEqual(vacio)
  })

  it('construye la ruta y es reversible', () => {
    const state: UrlState = {
      ...VACIO,
      locale: 'es',
      plazaSlug: 'condesa',
      categorySlug: 'bebidas',
    }
    expect(buildPath(state, BASE)).toBe('/visit-zibata/es/zona/condesa?categoria=bebidas')
    expect(parsePath('/visit-zibata/es/zona/condesa', '?categoria=bebidas', BASE)).toEqual(state)
    // El lugar manda sobre la plaza: su ficha ya dice a qué plaza pertenece.
    expect(
      buildPath(
        { ...VACIO, locale: 'es', plazaSlug: 'condesa', placeSlug: 'bendito-bocado' },
        BASE,
      ),
    ).toBe('/visit-zibata/es/lugar/bendito-bocado')
    // Sin barra final, como el inglés: es un archivo plano.
    expect(buildPath({ ...VACIO, locale: 'es' }, BASE)).toBe('/visit-zibata/es')
  })
})

describe('estado en la URL · árbol inglés', () => {
  it('usa sus propios segmentos y su propio parámetro de filtro', () => {
    expect(buildPath({ ...VACIO, locale: 'en', placeSlug: 'tomassa' }, BASE)).toBe(
      '/visit-zibata/en/place/tomassa',
    )
    expect(
      buildPath(
        { ...VACIO, locale: 'en', plazaSlug: 'condesa', categorySlug: 'breakfast-and-coffee' },
        BASE,
      ),
    ).toBe('/visit-zibata/en/area/condesa?category=breakfast-and-coffee')
    expect(buildPath({ ...VACIO, locale: 'en', infoTopic: 'privacidad' }, BASE)).toBe(
      '/visit-zibata/en/info/privacy',
    )
    // Sin barra final: es un archivo plano, no el índice de una carpeta.
    expect(buildPath({ ...VACIO, locale: 'en' }, BASE)).toBe('/visit-zibata/en')
    // Y se interpreta igual con barra o sin ella, por si alguien la escribe.
    expect(parsePath('/visit-zibata/en', '', BASE).locale).toBe('en')
    expect(parsePath('/visit-zibata/en/', '', BASE).locale).toBe('en')
  })

  it('la URL dice el idioma, y es reversible', () => {
    const state: UrlState = {
      ...VACIO,
      locale: 'en',
      plazaSlug: 'condesa',
      categorySlug: 'drinks',
    }
    expect(parsePath('/visit-zibata/en/area/condesa', '?category=drinks', BASE)).toEqual(state)
    expect(parsePath(buildPath(state, BASE).split('?')[0] ?? '', '?category=drinks', BASE)).toEqual(
      state,
    )
  })

  it('no mezcla árboles: los segmentos del otro idioma no se interpretan', () => {
    // "lugar" no existe en el árbol inglés, así que no abre ninguna ficha.
    expect(parsePath('/visit-zibata/en/lugar/tomassa', '', BASE).placeSlug).toBeNull()
    expect(parsePath('/visit-zibata/es/place/tomassa', '', BASE).placeSlug).toBeNull()
    // Y el parámetro español tampoco filtra en el árbol inglés.
    expect(parsePath('/visit-zibata/en/', '?categoria=italiana', BASE).categorySlug).toBeNull()
  })
})

describe('la lista de rutas del servidor de desarrollo', () => {
  // Es la que decide si una petición recibe `index.html` (una página) o se sirve tal cual (un
  // archivo). Si casa con todo, el servidor entrega HTML también para `/src/main.tsx` y la
  // aplicación se queda en blanco, que es exactamente lo que pasó.
  const sirve = (ruta: string) => APP_ROUTE.test(ruta.replace(/\/$/, ''))

  it('entrega la página en las rutas de la aplicación', () => {
    for (const ruta of [
      '',
      '/',
      'es',
      'en',
      'lugar/tomassa',
      'es/lugar/tomassa',
      'es/zona/paseo-zibata',
      'en/area/paseo-zibata',
      'es/categoria/italiana',
      'en/category/italian',
      'info/privacidad',
      'en/info/privacy',
    ]) {
      expect(sirve(ruta), ruta || '(raíz)').toBe(true)
    }
  })

  it('no entrega la página a los archivos ni a un camino inventado', () => {
    for (const ruta of [
      'src/main.tsx',
      'src/lib/url-state.ts',
      'assets/index-CjR7qGXK.js',
      '@vite/client',
      'node_modules/.vite/deps/react.js',
      'es/lugar/tomassa/extra',
      'zonas',
      'es/nada',
      'map/zibata.pmtiles',
    ]) {
      expect(sirve(ruta), ruta).toBe(false)
    }
  })
})

describe('enlaces antiguos con hash', () => {
  it('se traducen a su ruta equivalente, conservando el filtro', () => {
    expect(pathFromLegacyHash('#/lugar/tomassa', BASE)).toBe('/visit-zibata/es/lugar/tomassa')
    expect(pathFromLegacyHash('#/plaza/condesa?categoria=bebidas', BASE)).toBe(
      '/visit-zibata/es/zona/condesa?categoria=bebidas',
    )
    expect(pathFromLegacyHash('#/info/privacidad', BASE)).toBe('/visit-zibata/es/info/privacidad')
  })

  it('lo que no es un enlace antiguo reconocible se deja en paz', () => {
    expect(pathFromLegacyHash('', BASE)).toBeNull()
    expect(pathFromLegacyHash('#seccion', BASE)).toBeNull()
    expect(pathFromLegacyHash('#/otra/cosa', BASE)).toBeNull()
    expect(pathFromLegacyHash('#/plaza/<script>', BASE)).toBeNull()
  })
})

describe('el filtro por clase de lugar', () => {
  it('es una consulta de cualquier vista, igual en los dos idiomas, y es reversible', () => {
    const es: UrlState = { ...VACIO, locale: 'es', claseId: 'parque' }
    const en: UrlState = { ...VACIO, locale: 'en', claseId: 'parque' }
    expect(buildPath(es, BASE)).toBe('/visit-zibata/es?clase=parque')
    expect(buildPath(en, BASE)).toBe('/visit-zibata/en?class=parque')
    expect(parsePath('/visit-zibata/es', '?clase=parque', BASE)).toMatchObject(es)
    expect(parsePath('/visit-zibata/en', '?class=parque', BASE)).toMatchObject(en)
  })

  it('se combina con una categoría y con el sector, y un valor desconocido se ignora', () => {
    const conCategoria: UrlState = {
      ...VACIO,
      locale: 'es',
      categorySlug: 'italiana',
      claseId: 'plaza',
    }
    expect(buildPath(conCategoria, BASE)).toBe('/visit-zibata/es/categoria/italiana?clase=plaza')
    expect(parsePath('/visit-zibata/es', '?clase=supermercado', BASE).claseId).toBe('supermercado')
    expect(parsePath('/visit-zibata/es', '?clase=cine', BASE).claseId).toBeUndefined()
    expect(parsePath('/visit-zibata/es', '?clase=%3Cscript%3E', BASE).claseId).toBeUndefined()
  })
})

describe('una categoría sola es una página', () => {
  it('tiene una única dirección por idioma, y es reversible', () => {
    const es: UrlState = { ...VACIO, locale: 'es', categorySlug: 'italiana' }
    const en: UrlState = { ...VACIO, locale: 'en', categorySlug: 'italian' }
    expect(buildPath(es, BASE)).toBe('/visit-zibata/es/categoria/italiana')
    expect(buildPath(en, BASE)).toBe('/visit-zibata/en/category/italian')
    expect(parsePath('/visit-zibata/es/categoria/italiana', '', BASE)).toEqual(es)
    expect(parsePath('/visit-zibata/en/category/italian', '', BASE)).toEqual(en)
  })

  it('dentro de una zona sigue siendo un filtro, y un lugar manda sobre la categoría', () => {
    const condesa = { slug: 'condesa', clase: 'plaza' } as const
    expect(rutaDeCategoria('italiana', condesa, 'es', BASE)).toBe(
      '/visit-zibata/es/plaza/condesa?categoria=italiana',
    )
    expect(rutaDeCategoria('italiana', null, 'es', BASE)).toBe(
      '/visit-zibata/es/categoria/italiana',
    )
    expect(rutaDeCategoria(null, condesa, 'es', BASE)).toBe('/visit-zibata/es/plaza/condesa')
    expect(rutaDeCategoria(null, null, 'en', BASE)).toBe('/visit-zibata/en')
  })

  it('el enlace antiguo con parámetro se sigue entendiendo', () => {
    expect(parsePath('/visit-zibata/', '?categoria=italiana', BASE).categorySlug).toBe('italiana')
    expect(parsePath('/visit-zibata/es', '?categoria=italiana', BASE).categorySlug).toBe('italiana')
    expect(parsePath('/visit-zibata/en', '?category=italian', BASE).categorySlug).toBe('italian')
  })

  it('no mezcla árboles ni acepta slugs inválidos', () => {
    expect(parsePath('/visit-zibata/en/categoria/italiana', '', BASE).categorySlug).toBeNull()
    expect(parsePath('/visit-zibata/category/italian', '', BASE).categorySlug).toBeNull()
    expect(parsePath('/visit-zibata/es/categoria/<x>', '', BASE).categorySlug).toBeNull()
  })

  it('filtrar la portada es la misma vista, y una zona o un lugar es otra', () => {
    expect(vistaDe('/visit-zibata/es/categoria/italiana')).toBe(vistaDe('/visit-zibata/es'))
    expect(vistaDe('/visit-zibata/en/category/italian')).toBe(vistaDe('/visit-zibata/en'))
    expect(vistaDe('/visit-zibata/es/categoria/italiana')).toBe(vistaDe('/visit-zibata/es/'))
    expect(vistaDe('/visit-zibata/es/zona/condesa?categoria=bebidas')).toBe(
      vistaDe('/visit-zibata/es/zona/condesa'),
    )
    expect(vistaDe('/visit-zibata/es/zona/condesa')).not.toBe(vistaDe('/visit-zibata/es'))
  })
})

describe('la dirección de una zona lleva el nombre de su clase', () => {
  it.each(CLASES_DE_LUGAR)('%s va y vuelve en los dos idiomas', (clase) => {
    for (const locale of ['es', 'en'] as const) {
      const estado: UrlState = { ...VACIO, locale, plazaSlug: 'uno', plazaClase: clase }
      const ruta = buildPath(estado, BASE)
      expect(ruta).toBe(`/visit-zibata/${locale}/${SEGMENTOS_DE_ZONA[locale][clase]}/uno`)
      expect(parsePath(ruta, '', BASE)).toEqual(estado)
      expect(APP_ROUTE.test(ruta.replace('/visit-zibata/', ''))).toBe(true)
    }
  })

  it('la de antes se sigue leyendo, y sin clase es la que se escribe', () => {
    expect(parsePath('/visit-zibata/es/zona/condesa', '', BASE).plazaSlug).toBe('condesa')
    expect(parsePath('/visit-zibata/en/area/condesa', '', BASE).plazaSlug).toBe('condesa')
    expect(buildPath({ ...VACIO, locale: 'es', plazaSlug: 'condesa' }, BASE)).toBe(
      '/visit-zibata/es/zona/condesa',
    )
  })
})
