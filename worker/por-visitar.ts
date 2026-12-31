/**
 * Por visitar: los locales que una persona quiere conocer. Es la marca más privada de la guía.
 *
 * Se guarda en su cuenta para que no se pierda al cambiar de dispositivo y para nada más. No hay
 * conteo por lugar, ni índice por lugar, ni empuje en el orden de los demás (en el navegador sí ordena
 * la guía de su dueño): `senales.ts` no la lee y una
 * prueba lo fija. Lo que alguien quiere conocer es de esa persona, no de la comunidad.
 *
 * El patrón es el de los corazones (`favoritos.ts`): mismo cuerpo, mismos topes, y se acepta como
 * llegue. En la guía se llama Guardado y solo lo cambia su botón; una pestaña de la versión anterior
 * todavía lo vacía al marcar Visitado, y eso se acepta.
 */

/** Cuántos tiene esta cuenta. El tope y la forma del cambio son los de los corazones. */
export const CUANTOS_POR_VISITAR = 'SELECT COUNT(*) AS total FROM por_visitar WHERE cuenta_id = ?'

/** `INSERT OR IGNORE`: marcarlo dos veces no crea dos filas ni falla. */
export const ANADIR_POR_VISITAR =
  'INSERT OR IGNORE INTO por_visitar (cuenta_id, lugar_id, creado) VALUES (?, ?, ?)'

export const QUITAR_POR_VISITAR = 'DELETE FROM por_visitar WHERE cuenta_id = ? AND lugar_id = ?'

/** Los de esta cuenta, para que el dispositivo se ponga al día. */
export const MIS_POR_VISITAR = 'SELECT lugar_id FROM por_visitar WHERE cuenta_id = ?'
