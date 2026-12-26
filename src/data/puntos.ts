/**
 * Zonas y puntos de interés viven en el mismo archivo (`plazas.json`) y se distinguen por `tipo`. Una zona tiene
 * contorno ni página de zona; un punto de interés es un solo negocio en su propio lugar. Los dos salen en Explora
 * Zibatá (el punto abre la ficha de su local) y se dicen por su calle (la regla, en docs/DATOS.md).
 *
 * Sin dependencias a propósito: lo leen el navegador, el Worker, el panel y los scripts.
 */
import type { Plaza, Zona } from '../types/domain.ts'

/**
 * La clase de un lugar del mapa: decide su color, su ícono, su lugar en el filtro y si da sello en Tu Zibatá (solo
 * `plaza` y `parque`). Es independiente de ser zona o punto: una zona es `plaza`, `escuela`, `deporte`, `centro-medico` o `comunidad`; un punto
 * es `parque`, `escuela`, `deporte`, `supermercado`, `banco` o `comunidad` (ver `docs/PLAN-UNIFICAR-ZONAS-Y-PUNTOS.md`).
 */
export const CLASES_DE_LUGAR = [
  'plaza',
  'parque',
  'escuela',
  'deporte',
  'supermercado',
  'banco',
  'centro-medico',
  'comunidad',
] as const

export type ClaseDeLugar = (typeof CLASES_DE_LUGAR)[number]

/** Las clases que se pueden elegir enteras en el filtro de lugares ("Todos los parques"): todas. */
export const CLASES_FILTRABLES = CLASES_DE_LUGAR
export type ClaseFiltrable = ClaseDeLugar

export const esClaseFiltrable = (valor: string | null | undefined): valor is ClaseFiltrable =>
  CLASES_FILTRABLES.some((clase) => clase === valor)

/**
 * Los tipos de negocio: un local es de ese tipo por su categoría, esté en su propio punto o dentro de una zona, y si
 * la zona es de otro tipo lleva además su propio pin. Los demás tipos no tienen categorías: son de ellos los locales
 * de sus zonas. Un tipo de negocio nuevo suma aquí su fila (ver docs/MAPA.md).
 */
export const CATEGORIAS_DE_CLASE: Partial<Record<ClaseDeLugar, readonly string[]>> = {
  supermercado: ['supermercados', 'conveniencia'],
  banco: ['bancos-y-cajeros'],
  escuela: ['escuelas-y-universidades'],
  comunidad: ['informes-y-ventas', 'atencion-y-tramites', 'viveros'],
}

export const esPunto = (plaza: Pick<Plaza, 'tipo'>): boolean => plaza.tipo === 'punto'

export const esZona = (plaza: Plaza): plaza is Zona =>
  !esPunto(plaza) && plaza.geometry !== undefined
