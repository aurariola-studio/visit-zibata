/**
 * Dónde está un punto de interés: su calle y número, que es la ubicación real que publica Google Maps, y
 * solo cuando no la tiene, "A 250 m de Plaza Zielo". Es lo que una tarjeta o una ficha dicen de un punto
 * en vez del nombre de su zona.
 */
import { t } from '../i18n/index.ts'
import type { Catalog, Plaza } from '../types/domain.ts'

export function distancia(metros: number, locale: 'es' | 'en'): string {
  if (metros < 1000) return `${metros} m`
  const km = new Intl.NumberFormat(locale === 'es' ? 'es-MX' : 'en-US', {
    maximumFractionDigits: 1,
  }).format(metros / 1000)
  return `${km} km`
}

/** Las dos piezas de la frase, o nada si no hay zona abierta cerca o ya no existe. */
export function cercaniaDe(
  plaza: Plaza,
  catalog: Pick<Catalog, 'plazaById'>,
  locale: 'es' | 'en',
): { distancia: string; plaza: string } | null {
  const zona = plaza.cerca ? catalog.plazaById.get(plaza.cerca.plazaId) : undefined
  return plaza.cerca && zona
    ? { distancia: distancia(plaza.cerca.metros, locale), plaza: zona.name }
    : null
}

/** La calle del punto o, si Maps no la da, a cuánto queda de la zona más cercana. `null` si no hay ni una ni otra. */
export function ubicacionDePunto(
  plaza: Plaza,
  catalog: Pick<Catalog, 'plazaById'>,
  locale: 'es' | 'en',
): string | null {
  if (plaza.address) return plaza.address
  const cerca = cercaniaDe(plaza, catalog, locale)
  return cerca ? t('place.near', cerca) : null
}
