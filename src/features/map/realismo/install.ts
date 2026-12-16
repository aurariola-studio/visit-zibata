/**
 * Monta las capas propias de edificios y árboles sobre el mapa, con respaldo por falla: las extrusiones
 * nativas se ocultan solo cuando la capa propia terminó de cargar, y si una falla al montarse o al dibujar
 * se quita y la nativa vuelve.
 *
 * El estado queda en `data-realismo` del contenedor del mapa y se calcula de lo que de verdad está
 * visible, no de lo que se pretendía: una capa cuenta como propia si cargó y sus nativas están ocultas,
 * y como nativa si falló y sus nativas volvieron. Así una restauración rota no pasa por buena.
 *   cargando · completo (las dos propias) · degradado (una propia, una nativa) · respaldo (el mapa de siempre).
 * `data-realismo-sombras` dice si las sombras en vivo de los edificios están disponibles (si/no).
 */
import type { Map as MapLibreMap } from 'maplibre-gl'
import zonasBbox from '../../../../data/geographic/zonas-bbox.json' with { type: 'json' }
import { stencilReset } from '../internals.ts'
import { createBuildingsLayer, type LayerHooks } from './buildingsLayer.ts'
import { createEsculturaLayer } from './esculturaLayer.ts'
import { applyLevel, createQuality, type Quality, startGovernor } from './quality.ts'
import { createTreesLayer } from './treesLayer.ts'
import { createZonasLayer } from './zonasLayer.ts'
import { tintarZonas } from './zonasTinte.ts'

export type RealismState = 'cargando' | 'completo' | 'degradado' | 'respaldo'

/** Capas nativas que cada capa propia sustituye, y la capa nativa antes de la que se inserta. */
const PARTS = {
  edificios: { native: ['buildings', 'buildings-outside'], before: 'plaza-buildings-inactive' },
  arboles: { native: ['trees', 'tree-trunks', 'tree-shrubs'], before: 'buildings' },
} as const

const CASAS = 'realismo-casas'
/** Margen en grados (unos 300 m) para pedir las casas modelo antes de que la zona entre en pantalla. */
const MARGEN_CASAS = 0.003

type Part = keyof typeof PARTS
type Status = 'cargando' | 'propia' | 'nativa' | 'incoherente'

export function installRealism(
  map: MapLibreMap,
  baseUrl: string,
  plazaBuildingsUrl: string,
): { quality: Quality } {
  const quality = createQuality()
  const container = map.getContainer()
  const ready = new Set<Part>()
  const broken = new Set<Part>()
  const resetStencil = stencilReset(map)

  // Con el contexto perdido MapLibre destruye el estilo y consultarlo lanza: ahí nada se ve.
  const isVisible = (id: string): boolean => {
    try {
      return map.getLayer(id) !== undefined && map.getLayoutProperty(id, 'visibility') !== 'none'
    } catch {
      return false
    }
  }

  const statusOf = (part: Part): Status => {
    const native = PARTS[part].native
    if (broken.has(part)) return native.every(isVisible) ? 'nativa' : 'incoherente'
    if (ready.has(part)) return native.some(isVisible) ? 'incoherente' : 'propia'
    return 'cargando'
  }

  const publish = (): void => {
    const statuses = (Object.keys(PARTS) as Part[]).map(statusOf)
    // Mientras algo carga o una restauración no terminó, no se afirma nada.
    const state: RealismState = statuses.some((s) => s === 'cargando' || s === 'incoherente')
      ? 'cargando'
      : statuses.every((s) => s === 'propia')
        ? 'completo'
        : statuses.every((s) => s === 'nativa')
          ? 'respaldo'
          : 'degradado'
    container.dataset.realismo = state
  }

  const setVisibility = (layers: readonly string[], visible: boolean): void => {
    for (const id of layers) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
    }
  }

  /** Quita la capa propia y devuelve las nativas; solo entonces el estado puede decir que hay respaldo. */
  const restore = (part: Part, id: string): void => {
    try {
      if (map.getLayer(id)) map.removeLayer(id)
      // Las casas modelo reemplazan huellas de edificios.bin: sin él, o con las nativas de vuelta, se duplicarían.
      if (part === 'edificios' && map.getLayer(CASAS)) map.removeLayer(CASAS)
    } catch {
      // la capa ya no estaba
    }
    setVisibility(PARTS[part].native, true)
    map.triggerRepaint()
    publish()
  }

  const hooksFor = (part: Part, id: string): LayerHooks => ({
    quality,
    resetStencil,
    onReady: () => {
      if (broken.has(part)) return
      ready.add(part)
      setVisibility(PARTS[part].native, false)
      publish()
    },
    onFail: (error) => {
      console.error(`realismo: la capa ${id} falló y se vuelve a las extrusiones nativas`, error)
      broken.add(part)
      ready.delete(part)
      // Fuera del ciclo de dibujo: una capa no puede borrarse a sí misma mientras pinta.
      setTimeout(() => restore(part, id), 0)
    },
  })

  container.dataset.realismo = 'cargando'
  container.dataset.realismoSombras = resetStencil ? 'si' : 'no'
  // Fuera del contorno no se dibuja ningún edificio propio ni nativo: lo ocupa la imagen de contexto.
  setVisibility(['buildings-outside'], false)
  try {
    map.addLayer(
      createTreesLayer(
        'realismo-arboles',
        `${baseUrl}arboles.bin`,
        hooksFor('arboles', 'realismo-arboles'),
      ),
      PARTS.arboles.before,
    )
    map.addLayer(
      createBuildingsLayer(
        'realismo-edificios',
        `${baseUrl}edificios.bin`,
        hooksFor('edificios', 'realismo-edificios'),
      ),
      PARTS.edificios.before,
    )
  } catch (error) {
    console.error('realismo: no se pudieron montar las capas propias', error)
    for (const part of Object.keys(PARTS) as Part[]) {
      broken.add(part)
      restore(part, `realismo-${part}`)
    }
  }

  // Las casas modelo (Dos Aguas) y las alas de Altana van en un trozo aparte que se baja la primera vez que la vista
  // toca una de sus zonas.
  // Reemplazan huellas de edificios.bin: si no cargan o fallan, vuelven las extrusiones nativas de todo.
  let casasPedidas = false
  const pedirCasas = (): void => {
    if (casasPedidas || broken.has('edificios') || !map.getLayer('realismo-edificios')) return
    const vista = map.getBounds()
    const hayZona = zonasBbox.some(
      ([w, s, e, n]) =>
        vista.getWest() < (e as number) + MARGEN_CASAS &&
        vista.getEast() > (w as number) - MARGEN_CASAS &&
        vista.getSouth() < (n as number) + MARGEN_CASAS &&
        vista.getNorth() > (s as number) - MARGEN_CASAS,
    )
    if (!hayZona) return
    casasPedidas = true
    const caer = hooksFor('edificios', 'realismo-edificios').onFail
    import('./casasLayer.ts')
      .then(({ createCasasLayer }) => {
        if (broken.has('edificios') || !map.getLayer('realismo-edificios')) return
        map.addLayer(
          createCasasLayer(CASAS, `${baseUrl}casas.bin`, { quality, resetStencil, onFail: caer }),
          PARTS.edificios.before,
        )
      })
      .catch(caer)
  }
  map.on('moveend', pedirCasas)
  map.once('idle', pedirCasas)

  // La escultura de la rotonda es un adorno: si falla se quita sola y no cambia el estado del realismo.
  const escultura = 'realismo-escultura'
  try {
    map.addLayer(
      createEsculturaLayer(escultura, (error) => {
        console.error(`realismo: la capa ${escultura} falló y se quita`, error)
        setTimeout(() => {
          if (map.getLayer(escultura)) map.removeLayer(escultura)
        }, 0)
      }),
      PARTS.arboles.before,
    )
  } catch (error) {
    console.error('realismo: no se pudo montar la escultura', error)
  }

  // El color de las zonas pasa del volumen a un tinte solo cuando el detalle ya dibuja: sin él los edificios
  // conservan su color, que es lo que los identifica. Si el detalle falla se quita solo, vuelve el mapa de antes y
  // el estado del realismo no cambia. Las extrusiones nativas siguen mandando en selección y toque.
  const zonas = 'realismo-zonas'
  let devolver: (() => void) | null = null
  try {
    const orden = map.getLayersOrder()
    map.addLayer(
      createZonasLayer(zonas, plazaBuildingsUrl, {
        quality,
        resetStencil,
        onReady: () => {
          devolver = tintarZonas(map)
        },
        onFail: (error) => {
          console.error(`realismo: la capa ${zonas} falló y se quita`, error)
          setTimeout(() => {
            if (map.getLayer(zonas)) map.removeLayer(zonas)
            devolver?.()
          }, 0)
        },
      }),
      orden[orden.indexOf('plaza-buildings-rectos') + 1],
    )
  } catch (error) {
    console.error('realismo: no se pudo montar el detalle de las zonas', error)
  }

  // Calidad: arranca en 3 (con la razón de píxeles topada a 2) y baja sola si el mapa en movimiento va lento.
  applyLevel(map, quality, 3)
  const stopGovernor = startGovernor(map, quality)
  // Si el contexto WebGL se pierde (sobre todo en móviles al cambiar de app), MapLibre destruye el estilo y,
  // al recuperarlo, lo vuelve a montar SIN las capas propias (no sabe restaurarlas) y con las nativas como
  // las dejamos: ocultas. Por eso al recuperar el contexto se les devuelve la vista. Mientras tanto el
  // estado queda en "cargando": con el estilo destruido no hay nada que afirmar.
  const canvas = map.getCanvas()
  canvas.addEventListener('webglcontextlost', () => {
    stopGovernor()
    for (const part of Object.keys(PARTS) as Part[]) {
      broken.add(part)
      ready.delete(part)
    }
    publish()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    map.once('idle', () => {
      for (const part of Object.keys(PARTS) as Part[]) restore(part, `realismo-${part}`)
      // El detalle de las zonas tampoco se recupera: sin él los food trucks quedarían flotando.
      devolver?.()
    })
  })
  map.once('remove', () => {
    stopGovernor()
  })

  return { quality }
}
