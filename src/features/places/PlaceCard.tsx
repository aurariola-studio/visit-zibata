import { MapPin } from 'lucide-react'
import { type CSSProperties, useId, useRef } from 'react'
import { CategoryIcon } from '../../components/icons/CategoryIcon.tsx'
import { MarcaDePunto } from '../../components/ui/MarcaDePunto.tsx'
import { claseVars } from '../../config/palette.ts'
import { colorDeSector } from '../../config/sectorColors.ts'
import { useCatalog } from '../../data/CatalogContext.tsx'
import { esPunto } from '../../data/puntos.ts'
import { useElementWidth } from '../../hooks/useElementWidth.ts'
import { localized, t, useLocale } from '../../i18n/index.ts'
import { lista } from '../../lib/categorias.ts'
import { ubicacionDePunto } from '../../lib/cercania.ts'
import { rutaDeLugar } from '../../lib/url-state.ts'
import type { PlaceSummary } from '../../types/domain.ts'
import { etiquetaDeEstado } from './estadoTexto.ts'
import { caracteresQueCaben } from './lineaDeGiros.ts'
import { useZonedNow } from './OpenStatus.tsx'
import styles from './PlaceCard.module.css'
import { PlacePicture } from './PlacePicture.tsx'
import { girosOf } from './placeIcon.ts'

interface PlaceCardProps {
  place: PlaceSummary
  onOpen: (place: PlaceSummary) => void
  /** Muestra la plaza (útil en resultados de búsqueda que mezclan plazas). */
  showPlaza?: boolean
  /** Una fila más baja, para listas de muestra donde tienen que caber varias. */
  compact?: boolean
}

export function PlaceCard({ place, onOpen, showPlaza = false, compact = false }: PlaceCardProps) {
  const catalog = useCatalog()
  const plaza = catalog.plazaById.get(place.plazaId)
  // Un punto de interés no está en ninguna zona: su fila dice su calle, o a cuánto queda de la zona más cercana.
  const punto = plaza !== undefined && esPunto(plaza)
  const idioma = useLocale()
  /*
   * El estado, en una fila propia y con palabras: "Abierto hasta 02:00", "Cerrado, abre mañana
   * 09:00", "Sin horario", "Cerrado temporalmente". Antes era un punto sobre la foto, y el color solo
   * no alcanzaba: un círculo hueco no decía "sin horario" a nadie, y ninguno decía a qué hora.
   *
   * Solo el color distingue la importancia, y a propósito: abierto en verde, cerrado temporalmente en
   * naranja (el único que avisa, porque ir hoy a un local en obra es perder el viaje) y cerrado y sin
   * horario en el gris de apoyo. Sin negrita: en una columna de cien tarjetas la negrita compite con
   * el nombre. Los dos colores están elegidos para no confundirse con los de clase ni con el de la
   * zona de la fila de abajo (ver `--estado-abierto` en tokens.css).
   *
   * "Sin horario" y no "cerrado": de esos la guía no sabe si están abiertos, y decir cerrado sería
   * afirmar lo que no se sabe.
   */
  const { estado, texto: textoDeEstado } = etiquetaDeEstado(place, useZonedNow(), idioma)
  const idEstado = useId()
  // Ancho real de la fila de giros: es lo que decide cuántas etiquetas caben. Cero hasta medir.
  const filaRef = useRef<HTMLSpanElement>(null)
  const anchoFila = useElementWidth(filaRef, 0)
  // Todos los giros llevan icono, en su orden: el primero es el que define al local.
  const giros = girosOf(place, catalog)
  const iconos = giros.map((giro) => giro.icon)
  const ubicacion = showPlaza && plaza && punto ? ubicacionDePunto(plaza, catalog, idioma) : null
  /*
   * Aquí solo hay una línea: se nombran los giros que caben en ella, siempre al menos uno, y el
   * resto se cuenta ("Alitas y Hamburguesas +1"). Cuántos caben sale del ancho real de la fila, así
   * que en una hoja ancha se leen todas las etiquetas y en un teléfono se recortan con su cuenta.
   * Antes era un presupuesto fijo de 25 letras y por eso sobraba espacio y seguía saliendo "+1".
   *
   * Los giros se unen como en una frase ("A, B y C"), y el largo se mide sobre el texto ya unido:
   * el separador deja de ser siempre un punto medio, así que contarlo a mano mentiría.
   */
  const etiquetas = giros.map((giro) => localized(giro.label))
  const largoTotal = lista(etiquetas, idioma).length
  const presupuesto = (conContador: boolean) =>
    anchoFila === 0 ? 25 : caracteresQueCaben(anchoFila, iconos.length, conContador)
  // Si todo cabe sin contar nada se nombra todo; si no, se recorta y se reserva el sitio del "+N".
  const ANCHO_LINEA = largoTotal <= presupuesto(false) ? largoTotal : presupuesto(true)
  const nombres: string[] = []
  for (const nombre of etiquetas) {
    if (nombres.length > 0 && lista([...nombres, nombre], idioma).length > ANCHO_LINEA) break
    nombres.push(nombre)
  }
  const categoryLabel = lista(nombres, idioma)
  const resto = etiquetas.length - nombres.length
  const tituloCompleto = lista(etiquetas, idioma)

  // El número de local solo lo publica una minoría: en la lista crearía filas desiguales (unas con
  // dato, la mayoría sin él). Se muestra en la ficha, donde el dato se entiende con su fuente.

  return (
    <article className={styles.card} data-compact={compact || undefined}>
      {/*
       * Un enlace de verdad, no un botón. Abrir un lugar es navegar: la ruta existe, se comparte
       * y funciona sin JavaScript. Siendo botón, el navegador no podía ofrecer abrir en otra
       * pestaña, copiar la dirección ni enseñar el destino antes de pulsar, y un lector anunciaba
       * "botón" donde toca "enlace".
       *
       * El `onClick` sigue ahí para que dentro de la aplicación no se recargue la página, y por
       * eso pregunta por las teclas: con Ctrl, Cmd, Mayúsculas o el botón central, el gesto es
       * "ábrelo aparte" y hay que dejar que el navegador lo haga.
       */}
      <a
        className={styles.main}
        href={rutaDeLugar(place.slug, idioma, import.meta.env.BASE_URL)}
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          )
            return
          event.preventDefault()
          onOpen(place)
        }}
        aria-label={t('place.openDetail', { name: place.name })}
        // El estado como descripción: el nombre accesible lo fija `aria-label`, que tapa el texto de
        // dentro, y sin esto un lector no diría nunca si el local está abierto.
        aria-describedby={idEstado}
      >
        <span className={styles.thumb}>
          <PlacePicture
            photo={place.photos[0]}
            category={catalog.categoryOfGiro.get(place.giros[0] ?? '')}
            icons={iconos}
            sizes="64px"
            ratio="1 / 1"
            illustrationSize="sm"
          />
        </span>
        <span className={styles.body}>
          <span className={styles.name}>{place.name}</span>
          <span ref={filaRef} className={styles.category} title={tituloCompleto}>
            {/*
             * Cada icono lleva la tinta de su sector, el mismo color para todas las categorías y giros
             * de un sector (ver `config/sectorColors.ts`): el color dice el sector y lo que distingue una
             * categoría de otra es el icono y el nombre. La foto de la izquierda todavía usa el tono de
             * su categoría.
             */}
            {giros.map((giro) => (
              <CategoryIcon
                key={giro.id}
                name={giro.icon}
                size={14}
                style={{
                  color: colorDeSector(
                    catalog.sectorOfCategory.get(catalog.categoryOfGiro.get(giro.id)?.id ?? '')?.id,
                  ).tinta,
                }}
              />
            ))}
            <span className={styles.categoryText}>{categoryLabel}</span>
            {resto > 0 && <span className={styles.mas}>+{resto}</span>}
          </span>
          <span id={idEstado} className={styles.estado} data-estado={estado} data-nosnippet="">
            {textoDeEstado}
          </span>
          {/*
           * La zona, en su propia fila. Antes iba al final de la de giros ("Tacos · Plaza Luna") y se
           * leía como una etiqueta más: parecía que la plaza era algo que se come. Aquí separa los dos
           * datos y sigue contestando lo único que falta cuando la lista mezcla zonas: si queda lejos.
           *
           * En el color de su clase, el mismo con el que el marcador se ve en el mapa y la gota en
           * Explora Zibatá, para que la lista y el mapa se lean como el mismo sitio. Desde que todas
           * las zonas comparten un solo verde, el color de zona ya no distinguía nada.
           */}
          {showPlaza && plaza && !punto && (
            <span className={styles.area} style={claseVars(plaza.clase) as CSSProperties}>
              <MapPin aria-hidden="true" />
              {plaza.name}
            </span>
          )}
          {ubicacion && (
            <span className={styles.area}>
              <MarcaDePunto />
              {ubicacion}
            </span>
          )}
        </span>
      </a>
    </article>
  )
}
