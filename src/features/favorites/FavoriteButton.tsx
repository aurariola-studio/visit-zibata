import { Heart } from 'lucide-react'
import { t } from '../../i18n/index.ts'
import { ponerCorazonConAviso } from '../marcas/avisos.ts'
import styles from './FavoriteButton.module.css'
import { useFavorites } from './useFavorites.ts'

export function FavoriteButton({
  placeId,
  placeName,
  demo,
}: {
  placeId: string
  placeName: string
  /** En la demostración del tutorial, el corazón se enciende sin tocar las marcas reales. */
  demo?: { activo: boolean }
}) {
  const favorites = useFavorites()
  const active = demo ? demo.activo : favorites.has(placeId)
  const label = `${active ? t('favorites.remove') : t('favorites.add')}: ${placeName}`
  return (
    <button
      type="button"
      className={styles.button}
      aria-pressed={active}
      aria-label={label}
      title={active ? t('favorites.remove') : t('favorites.add')}
      onClick={() => {
        if (!demo) ponerCorazonConAviso(placeId, !active)
      }}
    >
      <Heart aria-hidden="true" fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
