// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/sincronizar.ts', () => ({
  MAXIMO_POR_ENVIO: 100,
  enviar: () => {},
  enviarEnTandas: () => {},
}))
vi.mock('../../lib/cuenta.ts', () => ({ hayCuenta: () => false }))

import { favoritesStore } from '../favorites/useFavorites.ts'
import { esVisitado, visitsStore } from '../visits/useVisits.ts'
import {
  cerrarAviso,
  deshacerAviso,
  ponerCorazonConAviso,
  quitarVisitadoConAviso,
} from './avisos.ts'
import { marcarVisitado, ponerPorVisitar } from './marcas.ts'
import { porVisitarStore } from './porVisitarStore.ts'

for (const almacen of [favoritesStore, visitsStore, porVisitarStore]) almacen.subscribe(() => {})

describe('el corazón sobre un local sin visitar', () => {
  beforeEach(() => {
    cerrarAviso()
    window.localStorage.clear()
    for (const clave of ['favoritos', 'visitas', 'por-visitar']) {
      window.dispatchEvent(new StorageEvent('storage', { key: `zibata:${clave}` }))
    }
  })

  it('marca Visitado y el corazón, y Deshacer lo deja como estaba; Guardado no se mueve', () => {
    ponerPorVisitar('cafe-aurora', true)
    ponerCorazonConAviso('cafe-aurora', true)
    expect(esVisitado('cafe-aurora')).toBe(true)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(true)
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)

    deshacerAviso()
    expect(esVisitado('cafe-aurora')).toBe(false)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(false)
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
  })

  it('sobre un local ya visitado no deja aviso: Deshacer no tiene nada que devolver', () => {
    marcarVisitado('cafe-aurora')
    ponerCorazonConAviso('cafe-aurora', true)
    deshacerAviso()
    expect(esVisitado('cafe-aurora')).toBe(true)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(true)
  })
})

describe('quitar Visitado', () => {
  beforeEach(() => {
    cerrarAviso()
    window.localStorage.clear()
    for (const clave of ['favoritos', 'visitas', 'por-visitar']) {
      window.dispatchEvent(new StorageEvent('storage', { key: `zibata:${clave}` }))
    }
  })

  it('quitar Visitado de un local guardado no toca Guardado, y Deshacer vuelve a como estaba', () => {
    marcarVisitado('cafe-aurora')
    ponerPorVisitar('cafe-aurora', true)
    ponerCorazonConAviso('cafe-aurora', true)
    quitarVisitadoConAviso('cafe-aurora')
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(false)

    deshacerAviso()
    expect(esVisitado('cafe-aurora')).toBe(true)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(true)
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
  })
})
