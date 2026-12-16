/**
 * La regla de alturas del mapa: todo lo vertical se mide en pisos. Cambiar `PISO` mueve las construcciones. Las
 * plantas traen su altura en metros en `flora.ts`: la copa de un árbol, entre 1½ y 3 pisos.
 * 3 m es un piso real, el mismo que usan los edificios genéricos (`build-mallas.ts`).
 */
export const PISO = 3
