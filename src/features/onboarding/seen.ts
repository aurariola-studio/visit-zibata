/**
 * Si el tutorial ya se mostró en este dispositivo. Vive aparte para que el arranque no cargue el
 * diálogo.
 *
 * En `localStorage` y no en `sessionStorage`: con el almacenamiento de sesión volvía a salir cada vez
 * que se abría el navegador, y a quien usa la guía cada semana le aparecía siempre. Se enseña una vez
 * y ya. Quien limpie el almacenamiento vuelve a verlo, que es lo mismo que le pasa a sus favoritos.
 */
import { assetUrl } from '../../lib/assets.ts'
import { parsePath } from '../../lib/url-state.ts'

const STORAGE_KEY = 'zibata:onboarding-visto'

/** La imagen del primer paso, lo más grande que se pinta en la primera visita. */
export const IMAGEN_DEL_TUTORIAL = 'tutorial/mapa.webp'

/**
 * El tutorial sale la primera vez y en la portada. Un enlace compartido abre su ficha sin él encima, y las
 * páginas de información cuentan igual, porque quien llega a /info/privacidad viene a leer eso.
 */
export function tocaTutorial(): boolean {
  const target = parsePath(
    window.location.pathname,
    window.location.search,
    import.meta.env.BASE_URL,
  )
  const isDeepLink =
    target.plazaSlug !== null ||
    target.placeSlug !== null ||
    target.categorySlug !== null ||
    target.sectorSlug !== null ||
    target.infoTopic !== null
  return !isDeepLink && !hasSeenOnboarding()
}

/**
 * El diálogo llega en un trozo aparte y su imagen no se descubría hasta pintarlo. Se pide desde el módulo de
 * entrada y no desde el HTML, que la haría bajar también a quien ya vio el tutorial.
 */
export function adelantarImagenDelTutorial(): void {
  if (!tocaTutorial()) return
  const enlace = document.createElement('link')
  enlace.rel = 'preload'
  enlace.as = 'image'
  enlace.href = assetUrl(IMAGEN_DEL_TUTORIAL)
  enlace.fetchPriority = 'high'
  document.head.append(enlace)
}

export function hasSeenOnboarding(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markOnboardingSeen(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Sin almacenamiento disponible: el tutorial podría reaparecer al recargar, sin más efectos.
  }
}
