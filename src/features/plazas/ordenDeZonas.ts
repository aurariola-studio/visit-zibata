/**
 * El orden de Explora Zibatá: el de siempre (más lugares primero) corrido por el algoritmo de la guía.
 *
 * No hay un puntaje de zona aparte. Se le pasa a `rankPlaces` la lista de todos los lugares, en el orden
 * de siempre, y cada zona va donde queda su primer lugar en el resultado. Así valen en la lista las
 * mismas cosas que en cualquier otra: lo que la persona marcó, lo que está abierto ahora, el empuje de la
 * comunidad y los huecos de descubrimiento. Sin señales de la persona, el algoritmo respeta el orden que
 * recibe, y por eso el de siempre es el desempate.
 */

/** Los lugares de cada zona, una zona tras otra, para ponérselos a `rankPlaces`. */
export function lugaresPorZona<Z extends { plaza: { id: string } }, P>(
  zonas: readonly Z[],
  lugaresDe: (plazaId: string) => readonly P[] | undefined,
): P[] {
  return zonas.flatMap(({ plaza }) => lugaresDe(plaza.id) ?? [])
}

/**
 * Las zonas según dónde quedó su primer lugar en la lista ya ordenada. Una zona sin lugares no aparece
 * en esa lista: se queda al final, en el orden que traía.
 */
export function ordenDeZonas<Z extends { plaza: { id: string } }>(
  zonas: readonly Z[],
  ordenados: readonly { plazaId: string }[],
): Z[] {
  const primera = new Map<string, number>()
  ordenados.forEach((lugar, posicion) => {
    if (!primera.has(lugar.plazaId)) primera.set(lugar.plazaId, posicion)
  })
  const posicion = (zona: Z) => primera.get(zona.plaza.id) ?? Number.MAX_SAFE_INTEGER
  // El sort es estable: a igual posición manda el orden con que llegan.
  return [...zonas].sort((a, b) => posicion(a) - posicion(b))
}
