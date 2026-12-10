/**
 * Zonas y puntos de interés viven en el mismo archivo (`plazas.json`) y se distinguen por `tipo`. Una zona tiene
 * contorno, página y sitio en las listas; un punto de interés es un solo negocio en su propio lugar y no tiene
 * ninguna de las tres cosas (la regla, en docs/DATOS.md).
 *
 * Sin dependencias a propósito: lo leen el navegador, el Worker, el panel y los scripts.
 */
import type { Plaza, Zona } from '../types/domain.ts'

/**
 * La clase de un lugar del mapa: decide su color, su ícono, su lugar en el filtro y si da sello en Tu Zibatá (solo
 * `plaza` y `parque`). Es independiente de ser zona o punto: una zona es `plaza`, `escuela` o `deporte`; un punto
 * es `parque`, `escuela`, `deporte`, `supermercado` o `banco` (ver `docs/PLAN-UNIFICAR-ZONAS-Y-PUNTOS.md`).
 */
export const CLASES_DE_LUGAR = [
  'plaza',
  'parque',
  'escuela',
  'deporte',
  'supermercado',
  'banco',
] as const

export type ClaseDeLugar = (typeof CLASES_DE_LUGAR)[number]

/** Las clases que se pueden elegir enteras en el filtro de lugares ("Todos los parques"): todas. */
export const CLASES_FILTRABLES = CLASES_DE_LUGAR
export type ClaseFiltrable = ClaseDeLugar

export const esClaseFiltrable = (valor: string | null | undefined): valor is ClaseFiltrable =>
  CLASES_FILTRABLES.some((clase) => clase === valor)

/**
 * Supermercado y banco son comercios: un local es de esa clase por su categoría, esté en su propio punto o dentro de
 * una plaza. En las demás clases manda el lugar donde está.
 */
export const CATEGORIAS_DE_CLASE: Partial<Record<ClaseDeLugar, readonly string[]>> = {
  supermercado: ['supermercados', 'conveniencia'],
  banco: ['bancos-y-cajeros'],
}

export const esPunto = (plaza: Pick<Plaza, 'tipo'>): boolean => plaza.tipo === 'punto'

export const esZona = (plaza: Plaza): plaza is Zona =>
  !esPunto(plaza) && plaza.geometry !== undefined
