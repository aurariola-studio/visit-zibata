import { afterEach, describe, expect, it, vi } from 'vitest'
import categoriasJson from '../data/commercial/categories.json' with { type: 'json' }
import lugaresJson from '../data/commercial/places.json' with { type: 'json' }
import plazasJson from '../data/commercial/plazas.json' with { type: 'json' }
import ajustesJson from '../data/geographic/ajustes-edificios.json' with { type: 'json' }
import type { AjusteEdificio } from '../src/data/ajustes-edificios.ts'
import { prepararQuitar, quitarAjuste } from './edificios.ts'

const base = {
  categories: categoriasJson as unknown as Record<string, unknown>,
  plazas: plazasJson as unknown as Record<string, unknown>,
  places: lugaresJson as unknown as Record<string, unknown>,
}
const conAjustes = (ajustes: unknown[]) => ({ ...base, ajustesEdificios: { ajustes } })
const existente: AjusteEdificio = {
  accion: 'ocultar',
  punto: { lat: 20.69, lng: -100.35 },
  motivo: 'Ya no existe',
  creado: '2026-11-01',
}

const quitar = (extra: Record<string, unknown> = {}) => ({
  operacion: 'quitar',
  punto: existente.punto,
  ...extra,
})

function ok(r: ReturnType<typeof prepararQuitar>) {
  if (!r.ok) throw new Error(`debía ser válido: ${r.problemas.join(' | ')}`)
  return r
}

describe('quitar un ajuste', () => {
  it('lo quita y deja los demás', () => {
    const otro = { ...existente, punto: { lat: 20.7, lng: -100.34 } }
    const r = ok(prepararQuitar(conAjustes([existente, otro]), quitar()))
    expect(r.archivo.ajustes).toEqual([otro])
    expect(r.resumen.total).toBe(1)
    expect(r.resumen.avisos.join(' ')).toMatch(/vuelve a aparecer/)
  })

  it('quitar uno que ya no está es un error', () => {
    const r = prepararQuitar(conAjustes([]), quitar())
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problemas.join(' ')).toMatch(/ya no existe/)
  })

  it('un archivo que no pasa el esquema no se sobrescribe', () => {
    const r = prepararQuitar(conAjustes([{ cosa: 1 }]), quitar())
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problemas.join(' ')).toMatch(/no pasa el esquema/)
  })

  it('desde el panel ya no se añaden ajustes', () => {
    const cuerpo = { operacion: 'ajustar', accion: 'ocultar', punto: existente.punto, motivo: 'x' }
    expect(prepararQuitar(conAjustes([existente]), cuerpo).ok).toBe(false)
  })
})

describe('en desarrollo (sin testigo)', () => {
  // El archivo real puede quedarse sin ajustes, y entonces no hay ninguno que quitar en seco.
  it.skipIf(ajustesJson.ajustes.length === 0)('con PANEL_ABIERTO valida y no escribe', async () => {
    const entorno = { PANEL_ABIERTO: 'si' } as never
    const [primero] = ajustesJson.ajustes
    const cuerpo = { operacion: 'quitar', punto: primero?.punto, confirmar: true }
    const r = await quitarAjuste(entorno, cuerpo)
    expect(r.ok && r.seco && r.confirmado).toBe(true)
    expect(r.ok && r.pr).toBeNull()
  })
})

describe('con GitHub simulado', () => {
  const REPO = 'dueno/repositorio'
  const entorno = {
    GITHUB_REPO: REPO,
    GITHUB_TOKEN: 'testigo-falso',
    GITHUB_RAMA: 'panel-contenido',
  }
  const json = (datos: unknown, estado = 200) =>
    new Response(JSON.stringify(datos), {
      status: estado,
      headers: { 'content-type': 'application/json' },
    })
  const enBase64 = (datos: unknown) => Buffer.from(JSON.stringify(datos)).toString('base64')

  function montar() {
    const arboles: { path: string }[][] = []
    const blobs: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const ruta = String(url).replace(`https://api.github.com/repos/${REPO}`, '')
        const metodo = init?.method ?? 'GET'
        const contenido: Record<string, unknown> = {
          '/contents/data/commercial/categories.json?ref=main': base.categories,
          '/contents/data/commercial/plazas.json?ref=main': base.plazas,
          '/contents/data/commercial/places.json?ref=main': base.places,
          '/contents/data/geographic/ajustes-edificios.json?ref=main': { ajustes: [existente] },
        }
        if (metodo === 'GET' && ruta in contenido) {
          return json({ encoding: 'base64', content: enBase64(contenido[ruta]) })
        }
        if (metodo === 'GET' && ruta.startsWith('/contents/')) return json({}, 404)
        if (metodo === 'GET' && ruta === '/git/ref/heads/main')
          return json({ object: { sha: 'm' } })
        if (metodo === 'GET' && ruta === '/git/ref/heads/panel-contenido') return json({}, 404)
        if (metodo === 'GET' && ruta.startsWith('/pulls?state=open')) return json([])
        if (metodo === 'GET' && ruta === '/git/commits/m') return json({ tree: { sha: 'tm' } })
        if (metodo === 'POST' && ruta === '/git/blobs') {
          blobs.push(String(JSON.parse(String(init?.body)).content))
          return json({ sha: `blob-${blobs.length}` })
        }
        if (metodo === 'POST' && ruta === '/git/trees') {
          arboles.push(JSON.parse(String(init?.body)).tree)
          return json({ sha: 'arbol' })
        }
        if (metodo === 'POST' && ruta === '/git/commits') return json({ sha: 'commit' })
        if (metodo === 'POST' && ruta === '/git/refs') return json({})
        if (metodo === 'POST' && ruta === '/pulls') {
          return json({ number: 9, html_url: 'https://github.test/pull/9' })
        }
        throw new Error(`llamada inesperada: ${metodo} ${ruta}`)
      }),
    )
    return { arboles, blobs }
  }

  afterEach(() => vi.unstubAllGlobals())

  it('manda solo ajustes-edificios.json, sin ese ajuste', async () => {
    const { arboles, blobs } = montar()
    const r = await quitarAjuste(entorno, quitar({ confirmar: true }))
    expect(r.ok && r.pr?.numero).toBe(9)
    expect(arboles[0]?.map((fila) => fila.path)).toEqual(['data/geographic/ajustes-edificios.json'])
    expect((JSON.parse(blobs[0] ?? '{}') as { ajustes: unknown[] }).ajustes).toEqual([])
    expect(blobs[0]?.endsWith('\n')).toBe(true)
  })

  it('sin confirmar, o con algo inválido, no escribe nada', async () => {
    const { arboles } = montar()
    const sin = await quitarAjuste(entorno, quitar())
    expect(sin.ok && sin.confirmado).toBe(false)
    const mala = await quitarAjuste(entorno, quitar({ motivo: 'x', confirmar: true }))
    expect(mala.ok).toBe(false)
    expect(arboles).toHaveLength(0)
    const metodos = vi.mocked(fetch).mock.calls.map(([, init]) => init?.method ?? 'GET')
    expect(metodos.every((metodo) => metodo === 'GET')).toBe(true)
  })
})
