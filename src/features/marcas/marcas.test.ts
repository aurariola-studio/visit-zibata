// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sync = vi.hoisted(() => ({
  enviados: [] as { ruta: string; cuerpo: unknown }[],
  cuenta: false,
}))

vi.mock('../../lib/sincronizar.ts', () => ({
  MAXIMO_POR_ENVIO: 100,
  enviar: (ruta: string, cuerpo: unknown) => {
    sync.enviados.push({ ruta, cuerpo })
  },
  enviarEnTandas: <T>(ruta: string, elementos: readonly T[], cuerpoDe: (tanda: T[]) => unknown) => {
    for (let desde = 0; desde < elementos.length; desde += 100) {
      sync.enviados.push({ ruta, cuerpo: cuerpoDe(elementos.slice(desde, desde + 100)) })
    }
  },
}))
vi.mock('../../lib/cuenta.ts', () => ({ hayCuenta: () => sync.cuenta }))

import { favoritesStore } from '../favorites/useFavorites.ts'
import { ratingsStore } from '../ratings/useRatings.ts'
import { esVisitado, visitsStore } from '../visits/useVisits.ts'
import {
  curarMarcas,
  marcarVisitado,
  ponerCorazon,
  ponerNota,
  ponerPorVisitar,
  quitarVisitado,
  restaurar,
} from './marcas.ts'
import { porVisitarStore } from './porVisitarStore.ts'

const CLAVES = ['favoritos', 'calificaciones', 'visitas', 'por-visitar']
// El almacén solo atiende el evento storage (y suelta su caché) si alguien está suscrito.
for (const almacen of [favoritesStore, ratingsStore, visitsStore, porVisitarStore]) {
  almacen.subscribe(() => {})
}
const leer = (clave: string) => JSON.parse(window.localStorage.getItem(`zibata:${clave}`) ?? 'null')
const rutas = () => sync.enviados.map((e) => e.ruta)

describe('las cuatro marcas', () => {
  beforeEach(() => {
    window.localStorage.clear()
    for (const clave of CLAVES) {
      window.dispatchEvent(new StorageEvent('storage', { key: `zibata:${clave}` }))
    }
    sync.enviados.length = 0
    sync.cuenta = true
  })

  it('Visitado guarda una sola fecha, la de hoy', () => {
    marcarVisitado('cafe-aurora', new Date(2026, 11, 24, 10))
    expect(leer('visitas')).toEqual({ 'cafe-aurora': ['2026-12-24'] })
    expect(esVisitado('cafe-aurora')).toBe(true)
  })

  it('Guardado solo cambia si se toca: ni Visitado ni el corazón, puestos o quitados, lo mueven', () => {
    ponerPorVisitar('cafe-aurora', true)
    const sigue = () => expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
    marcarVisitado('cafe-aurora')
    sigue()
    ponerCorazon('cafe-aurora', true)
    sigue()
    quitarVisitado('cafe-aurora')
    sigue()
    ponerCorazon('cafe-aurora', true)
    sigue()
    expect(rutas().filter((ruta) => ruta === '/api/por-visitar')).toHaveLength(1)
  })

  it('un local ya visitado se puede guardar por visitar: quiero volver', () => {
    marcarVisitado('cafe-aurora')
    ponerPorVisitar('cafe-aurora', true)
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
    expect(esVisitado('cafe-aurora')).toBe(true)
    ponerPorVisitar('cafe-aurora', false)
    expect(esVisitado('cafe-aurora')).toBe(true)
  })

  it('el corazón marca Visitado si hacía falta, y las estrellas siguen exigiéndolo', () => {
    expect(ponerNota('cafe-aurora', 4)).toBe(false)
    expect(ratingsStore.read().size).toBe(0)
    ponerCorazon('cafe-aurora', true)
    expect(esVisitado('cafe-aurora')).toBe(true)
    expect(leer('favoritos')).toEqual(['cafe-aurora'])
    expect(ponerNota('cafe-aurora', 4)).toBe(true)
    expect(leer('calificaciones')).toEqual({ 'cafe-aurora': 4 })
  })

  it('quitar el corazón o las estrellas no quita Visitado', () => {
    marcarVisitado('cafe-aurora')
    ponerCorazon('cafe-aurora', true)
    ponerNota('cafe-aurora', 4)
    ponerCorazon('cafe-aurora', false)
    ponerNota('cafe-aurora', null)
    expect(leer('favoritos')).toEqual([])
    expect(leer('calificaciones')).toEqual({})
    expect(esVisitado('cafe-aurora')).toBe(true)
  })

  it('un corazón sobre un local ya visitado no le añade otra fecha', () => {
    marcarVisitado('cafe-aurora', new Date(2026, 11, 24, 10))
    ponerCorazon('cafe-aurora', true)
    expect(leer('visitas')).toEqual({ 'cafe-aurora': ['2026-12-24'] })
  })

  it('quitar Visitado borra el corazón y las estrellas y avisa de lo que había', () => {
    marcarVisitado('cafe-aurora')
    ponerCorazon('cafe-aurora', true)
    ponerNota('cafe-aurora', 3.5)
    const copia = quitarVisitado('cafe-aurora')
    expect(copia).toEqual({ fechas: [expect.any(String)], corazon: true, nota: 3.5 })
    expect(esVisitado('cafe-aurora')).toBe(false)
    expect(favoritesStore.read().has('cafe-aurora')).toBe(false)
    expect(ratingsStore.read().has('cafe-aurora')).toBe(false)
  })

  it('quitar Visitado de un local que no lo estaba no hace nada', () => {
    expect(quitarVisitado('cafe-aurora')).toBeNull()
    expect(sync.enviados).toHaveLength(0)
  })

  it('al quitar viajan corazón y nota antes que Visitado, y Visitado va con null', () => {
    marcarVisitado('cafe-aurora')
    ponerCorazon('cafe-aurora', true)
    ponerNota('cafe-aurora', 5)
    sync.enviados.length = 0
    quitarVisitado('cafe-aurora')
    expect(sync.enviados).toEqual([
      { ruta: '/api/favoritos', cuerpo: { quitar: ['cafe-aurora'] } },
      { ruta: '/api/calificaciones', cuerpo: { notas: { 'cafe-aurora': null } } },
      { ruta: '/api/visitas', cuerpo: { fechas: { 'cafe-aurora': null } } },
    ])
  })

  it('Deshacer devuelve Visitado con TODAS sus fechas, luego el corazón y la nota, en ese orden', () => {
    visitsStore.write(new Map([['cafe-aurora', ['2026-09-01', '2026-10-05', '2026-11-20']]]))
    favoritesStore.write(new Set(['cafe-aurora']))
    ratingsStore.write(new Map([['cafe-aurora', 4.5]]))
    const copia = quitarVisitado('cafe-aurora')
    expect(copia?.fechas).toEqual(['2026-09-01', '2026-10-05', '2026-11-20'])
    sync.enviados.length = 0
    if (copia) restaurar('cafe-aurora', copia)
    expect(leer('visitas')).toEqual({ 'cafe-aurora': ['2026-09-01', '2026-10-05', '2026-11-20'] })
    expect(leer('favoritos')).toEqual(['cafe-aurora'])
    expect(leer('calificaciones')).toEqual({ 'cafe-aurora': 4.5 })
    expect(rutas()).toEqual(['/api/visitas', '/api/favoritos', '/api/calificaciones'])
  })

  it('Deshacer respeta Guardado: lo que se guardó mientras el aviso seguía a la vista se queda', () => {
    marcarVisitado('cafe-aurora')
    const copia = quitarVisitado('cafe-aurora')
    ponerPorVisitar('cafe-aurora', true)
    if (copia) restaurar('cafe-aurora', copia)
    expect(esVisitado('cafe-aurora')).toBe(true)
    expect(porVisitarStore.read().has('cafe-aurora')).toBe(true)
  })
})

describe('curarMarcas', () => {
  beforeEach(() => {
    window.localStorage.clear()
    for (const clave of CLAVES) {
      window.dispatchEvent(new StorageEvent('storage', { key: `zibata:${clave}` }))
    }
    sync.enviados.length = 0
    sync.cuenta = false
  })

  const ahora = new Date(2026, 11, 24, 12)

  it('un corazón o una nota sin Visitado pasan a tenerlo, con fecha de hace 60 días', () => {
    favoritesStore.write(new Set(['a', 'b']))
    ratingsStore.write(
      new Map([
        ['b', 4 as const],
        ['c', 2 as const],
      ]),
    )
    visitsStore.write(new Map([['b', ['2026-12-01']]]))
    expect(curarMarcas(ahora)).toBe(2)
    expect(leer('visitas')).toEqual({ a: ['2026-10-25'], b: ['2026-12-01'], c: ['2026-10-25'] })
  })

  it('es idempotente y no toca nada si no hay nada que reparar', () => {
    favoritesStore.write(new Set(['a']))
    curarMarcas(ahora)
    const despues = window.localStorage.getItem('zibata:visitas')
    expect(curarMarcas(ahora)).toBe(0)
    expect(window.localStorage.getItem('zibata:visitas')).toBe(despues)
  })

  it('no recorta ninguna fecha que ya hubiera', () => {
    visitsStore.write(new Map([['a', ['2026-01-01', '2026-02-01', '2026-03-01']]]))
    favoritesStore.write(new Set(['a', 'z']))
    curarMarcas(ahora)
    expect(leer('visitas').a).toEqual(['2026-01-01', '2026-02-01', '2026-03-01'])
  })

  it('sin cuenta repara solo en local: no manda nada, así no nace una cuenta aquí', () => {
    favoritesStore.write(new Set(['a']))
    curarMarcas(ahora)
    expect(sync.enviados).toHaveLength(0)
  })

  it('con cuenta lo sube en tandas de cien', () => {
    sync.cuenta = true
    favoritesStore.write(new Set(Array.from({ length: 230 }, (_, i) => `local-${i}`)))
    expect(curarMarcas(ahora)).toBe(230)
    const tandas = sync.enviados.map(
      (e) => Object.keys((e.cuerpo as { fechas: object }).fechas).length,
    )
    expect(tandas).toEqual([100, 100, 30])
    expect(new Set(rutas())).toEqual(new Set(['/api/visitas']))
  })

  it('un local visitado y por visitar a la vez es válido: quiero volver, y no se toca', () => {
    sync.cuenta = true
    porVisitarStore.write(new Set(['a']))
    visitsStore.write(new Map([['a', ['2026-12-01']]]))
    expect(curarMarcas(ahora)).toBe(0)
    expect([...porVisitarStore.read()]).toEqual(['a'])
    expect(sync.enviados).toHaveLength(0)
  })

  it('una pestaña vieja que escribe un corazón sin visita queda reparada al arrancar', () => {
    window.localStorage.setItem('zibata:favoritos', JSON.stringify(['cafe-aurora']))
    window.dispatchEvent(new StorageEvent('storage', { key: 'zibata:favoritos' }))
    expect(esVisitado('cafe-aurora')).toBe(false)
    curarMarcas(ahora)
    expect(esVisitado('cafe-aurora')).toBe(true)
  })
})

describe('el primer gesto con marcas de antes y sin cuenta', () => {
  beforeEach(() => {
    window.localStorage.clear()
    for (const clave of CLAVES) {
      window.dispatchEvent(new StorageEvent('storage', { key: `zibata:${clave}` }))
    }
    sync.enviados.length = 0
    sync.cuenta = false
  })

  it('sube las cuatro marcas antes del gesto', () => {
    favoritesStore.write(new Set(['a']))
    ratingsStore.write(new Map([['a', 5 as const]]))
    visitsStore.write(new Map([['a', ['2026-11-01']]]))
    porVisitarStore.write(new Set(['b']))
    sync.enviados.length = 0
    marcarVisitado('c')
    const subidas = sync.enviados
      .slice(0, 4)
      .map((e) => e.ruta)
      .sort()
    expect(subidas).toEqual([
      '/api/calificaciones',
      '/api/favoritos',
      '/api/por-visitar',
      '/api/visitas',
    ])
    // Y el gesto va después de la subida, no antes.
    expect(sync.enviados.slice(4).some((e) => e.ruta === '/api/visitas')).toBe(true)
  })
})
