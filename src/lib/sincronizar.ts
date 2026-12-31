/**
 * El canal por el que lo que marca una persona llega a su cuenta.
 *
 * Cuatro cosas lo usan (favoritos, calificaciones, visitas y por visitar) y las cuatro se comportan
 * igual, que es lo que vale la pena fijar en un solo sitio:
 *
 *  - **Nunca bloquea el gesto.** Lo que la persona hizo ya está guardado en su dispositivo antes de
 *    que esto empiece; el envío va detrás y no lo espera nadie.
 *  - **Nunca anuncia un fallo.** Si no hay red, si no hay cuenta o si el servidor responde mal, lo
 *    local sigue intacto y lo único que se pierde es que cuente fuera de este dispositivo. Avisar de
 *    eso con un cartel sería alarmar por algo que no le impide nada a nadie.
 *  - **Nunca crea cuenta por su cuenta.** La crea `cabecerasDeCuenta` solo cuando hace falta, que es
 *    la primera vez que hay algo que guardar fuera (ver lib/cuenta.ts).
 *  - **Llegan en el orden en que se mandaron.** Antes cada envío salía por su lado y no había garantía
 *    de cuál llegaba primero; con Deshacer (quitar Visitado y devolverlo al momento) eso podía dejar un
 *    corazón fuera del conteo público. Ahora van en cola, uno detrás de otro.
 *  - **Ninguno detiene a los demás.** Cada envío se corta solo si la red no contesta en unos
 *    segundos (`fetchConLimite`), porque en una cola un `fetch` colgado frenaría todo lo que viene.
 */
import { cabecerasDeCuenta, fetchConLimite } from './cuenta.ts'

/** El Worker rechaza la petición entera si trae más de cien lugares: se manda de cien en cien. */
export const MAXIMO_POR_ENVIO = 100

let cola: Promise<void> = Promise.resolve()

async function mandar(ruta: string, cuerpo: unknown): Promise<void> {
  try {
    const cabeceras = await cabecerasDeCuenta()
    if (!cabeceras) return
    await fetchConLimite(ruta, {
      method: 'POST',
      headers: { ...cabeceras, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
    })
  } catch {
    // Lo marcado ya está en este dispositivo. Lo único que se pierde es que salga de él.
  }
}

/** Manda un cambio a la API. No devuelve nada porque no hay nada que hacer con el resultado. */
export function enviar(ruta: string, cuerpo: unknown): void {
  // `mandar` nunca rechaza, así que la cola no se rompe por un envío que falle.
  cola = cola.then(() => mandar(ruta, cuerpo))
}

/** Manda una lista larga en tandas, cada una con la forma que pida `cuerpoDe`. */
export function enviarEnTandas<T>(
  ruta: string,
  elementos: readonly T[],
  cuerpoDe: (tanda: T[]) => unknown,
): void {
  for (let desde = 0; desde < elementos.length; desde += MAXIMO_POR_ENVIO) {
    enviar(ruta, cuerpoDe(elementos.slice(desde, desde + MAXIMO_POR_ENVIO)))
  }
}
