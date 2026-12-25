import { Heart } from 'lucide-react'
import { useId } from 'react'
import { t } from '../../i18n/index.ts'
import { ponerCorazon } from '../marcas/marcas.ts'
import { useVisitado } from '../marcas/useMarcas.ts'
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
  demo?: { activo: boolean; habilitado: boolean }
}) {
  const favorites = useFavorites()
  const visitado = useVisitado(placeId)
  const ayuda = useId()
  const active = demo ? demo.activo : favorites.has(placeId)
  const habilitado = demo ? demo.habilitado : visitado
  // Sin Visitado no se puede poner. Quitarlo siempre se puede, aunque el local ya no figure visitado.
  const apagado = !habilitado && !active
  const label = `${active ? t('favorites.remove') : t('favorites.add')}: ${placeName}`
  return (
    <>
      <button
        type="button"
        className={styles.button}
        aria-pressed={active}
        aria-disabled={apagado}
        aria-describedby={apagado ? ayuda : undefined}
        aria-label={label}
        title={
          apagado ? t('marcas.necesitaVisita') : active ? t('favorites.remove') : t('favorites.add')
        }
        onClick={() => {
          if (!demo && !apagado) ponerCorazon(placeId, !active)
        }}
      >
        <Heart aria-hidden="true" fill={active ? 'currentColor' : 'none'} />
      </button>
      {apagado && (
        <span id={ayuda} className="visually-hidden">
          {t('marcas.necesitaVisita')}
        </span>
      )}
    </>
  )
}
