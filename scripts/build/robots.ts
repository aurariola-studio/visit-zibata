/**
 * El `robots.txt` del sitio.
 *
 * Permite rastrear todo, salvo una cosa: el filtro de categoría o de sector **dentro de una zona**
 * (`/es/plaza/x?categoria=y`, `/es/plaza/x?sector=y`, `/en/plaza/x?category=y`). Ahí la categoría no es una página sino un estado de la
 * zona, con el canónico de la zona, y las cápsulas de la interfaz enlazan a esas direcciones: sin esta
 * regla un rastreador que ejecuta JavaScript las sigue todas (unas cien casi idénticas a su zona).
 * Google dice que `robots.txt` es el método principal para esto y que el canónico solo lo reduce con el
 * tiempo (https://developers.google.com/search/docs/crawling-indexing/crawling-managing-faceted-navigation).
 *
 * No toca lo que sí es una página: las zonas, las fichas y `/es/categoria/x` (`/en/category/x`). Tampoco la
 * portada con `?categoria=`, que el Worker redirige y que un rastreador tiene que poder seguir.
 *
 * La regla sin prefijo (`/zona/*?categoria=`) se queda: son las direcciones de antes de `/es/`, que el Worker
 * redirige, y así un rastreador no pide una por una las cien que tuvieron filtro.
 */
import type { Locale } from '../../src/i18n/index.ts'
import { PREFIX, SEGMENTS, segmentosDeZona, ZONA_ANTIGUA } from '../../src/lib/url-state.ts'

export function robotsTxt(base: string, sitemapUrl?: string): string {
  const raiz = base.endsWith('/') ? base : `${base}/`
  // Sacadas de la tabla de rutas: cada clase de zona tiene su segmento y el nombre del parámetro
  // cambia con el idioma. Incluye `/zona/`, que redirige: así un rastreador no pide sus filtros.
  const filtros = (Object.keys(SEGMENTS) as Locale[]).flatMap((locale) =>
    segmentosDeZona(locale).flatMap((zona) =>
      [SEGMENTS[locale].category, SEGMENTS[locale].sector].map(
        (parametro) => `Disallow: ${raiz}${PREFIX[locale]}/${zona}/*?${parametro}=`,
      ),
    ),
  )
  // Y la de antes del prefijo, que el Worker redirige: así un rastreador no pide una por una las cien
  // que tuvieron filtro.
  const legado = `Disallow: ${raiz}${ZONA_ANTIGUA.es}/*?${SEGMENTS.es.category}=`
  return [
    'User-agent: *',
    'Allow: /',
    ...filtros,
    legado,
    ...(sitemapUrl ? [`Sitemap: ${sitemapUrl}`] : []),
    '',
  ].join('\n')
}

/** Escapa lo que en una expresión regular tiene significado propio. */
const literal = (texto: string): string => texto.replace(/[.+?^${}()|[\]\\]/g, '\\$&')

/**
 * Si una regla `Disallow` bloquea una ruta, con la semántica de Google: prefijo, `*` por cualquier
 * secuencia y `$` por el final. Solo para las pruebas.
 */
export function bloquea(regla: string, rutaConConsulta: string): boolean {
  const final = regla.endsWith('$')
  const cuerpo = final ? regla.slice(0, -1) : regla
  const patron = cuerpo.split('*').map(literal).join('.*')
  return new RegExp(`^${patron}${final ? '$' : ''}`).test(rutaConConsulta)
}
