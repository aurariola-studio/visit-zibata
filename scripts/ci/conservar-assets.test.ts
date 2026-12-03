import { execFile } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, expect, it } from 'vitest'

/** Lo que corre antes de publicar: que la versión anterior no desaparezca, y que nada raro entre con ella. */
const servidores: Server[] = []
afterEach(() => {
  for (const servidor of servidores.splice(0)) servidor.close()
})

function compilado(archivos: Record<string, string>): string {
  const dist = mkdtempSync(join(tmpdir(), 'dist-'))
  mkdirSync(join(dist, 'assets'))
  for (const [nombre, texto] of Object.entries(archivos)) {
    writeFileSync(join(dist, 'assets', nombre), texto)
  }
  return dist
}

/** Sirve una carpeta como si fuera el sitio publicado. Se lee entera al empezar: ninguna ruta sale de la petición. */
async function publicado(dist: string): Promise<string> {
  const rutas = [
    'assets-publicados.json',
    ...readdirSync(join(dist, 'assets')).map((n) => `assets/${n}`),
  ]
  const archivos = new Map(
    rutas
      .filter((ruta) => existsSync(join(dist, ruta)))
      .map((ruta) => [`/${ruta}`, readFileSync(join(dist, ruta))]),
  )
  const servidor = createServer((peticion, respuesta) => {
    const archivo = archivos.get(peticion.url ?? '')
    if (!archivo) return void respuesta.writeHead(404).end('no está')
    respuesta.end(archivo)
  })
  servidores.push(servidor)
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo))
  return `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
}

async function conservar(dist: string, sitio: string): Promise<string> {
  const { stdout } = await promisify(execFile)('node', [
    'scripts/ci/conservar-assets.ts',
    dist,
    sitio,
  ])
  return stdout
}

const leer = (dist: string, nombre: string) => readFileSync(join(dist, 'assets', nombre), 'utf8')
const lista = (dist: string) =>
  JSON.parse(readFileSync(join(dist, 'assets-publicados.json'), 'utf8')) as {
    propios: Record<string, string>
    anteriores: Record<string, string>
  }

const A = {
  'index-aaaaaaaa.js': 'uno',
  'MapView-aaaaaaaa.js': 'mapa uno',
  'base-cccccccc.css': 'x',
}
const B = { 'index-bbbbbbbb.js': 'dos', 'base-cccccccc.css': 'x' }
const C = { 'index-dddddddd.js': 'tres', 'base-cccccccc.css': 'x' }

/** Una versión ya publicada, con su lista. La primera vez no hay de dónde leerla. */
async function primera(archivos: Record<string, string>) {
  const dist = compilado(archivos)
  const salida = await conservar(dist, await publicado(compilado({})))
  return { dist, salida }
}

it('sin lista publicada no trae nada, avisa y deja la suya', async () => {
  const { dist, salida } = await primera(A)
  expect(salida).toContain('::warning::')
  expect(Object.keys(lista(dist).propios).sort()).toEqual(Object.keys(A).sort())
  expect(lista(dist).anteriores).toEqual({})
})

it('trae lo que la versión nueva ya no lleva, una sola versión atrás', async () => {
  const a = await primera(A)
  const b = compilado(B)
  await conservar(b, await publicado(a.dist))
  expect(leer(b, 'index-aaaaaaaa.js')).toBe('uno')
  expect(leer(b, 'MapView-aaaaaaaa.js')).toBe('mapa uno')
  expect(Object.keys(lista(b).propios).sort()).toEqual(Object.keys(B).sort())

  const c = compilado(C)
  await conservar(c, await publicado(b))
  expect(leer(c, 'index-bbbbbbbb.js')).toBe('dos')
  expect(existsSync(join(c, 'assets', 'index-aaaaaaaa.js'))).toBe(false)
})

it('publicar otra vez la misma versión no borra la anterior', async () => {
  const a = await primera(A)
  const b = compilado(B)
  await conservar(b, await publicado(a.dist))
  const otraVez = compilado(B)
  await conservar(otraVez, await publicado(b))
  expect(leer(otraVez, 'MapView-aaaaaaaa.js')).toBe('mapa uno')
})

it('no sobrescribe, ni acepta nombres raros ni contenido que no es el anotado', async () => {
  const a = await primera({
    ...A,
    'pagina-aaaaaaaa.html': '<p>no</p>',
    'cambiado-aaaaaaaa.js': 'antes',
  })
  writeFileSync(join(a.dist, 'assets', 'cambiado-aaaaaaaa.js'), 'otro contenido')
  const b = compilado({ ...B, 'base-cccccccc.css': 'la nueva' })
  const salida = await conservar(b, await publicado(a.dist))
  expect(leer(b, 'base-cccccccc.css')).toBe('la nueva')
  expect(existsSync(join(b, 'assets', 'pagina-aaaaaaaa.html'))).toBe(false)
  expect(existsSync(join(b, 'assets', 'cambiado-aaaaaaaa.js'))).toBe(false)
  expect(salida).toContain('nombre no admitido')
  expect(salida).toContain('la huella no coincide')
  expect(Object.keys(lista(b).anteriores).sort()).toEqual([
    'MapView-aaaaaaaa.js',
    'index-aaaaaaaa.js',
  ])
})

it('con el sitio caído publica igual', async () => {
  const b = compilado(B)
  const salida = await conservar(b, 'http://127.0.0.1:9')
  expect(salida).toContain('conservados: 0')
  expect(lista(b).anteriores).toEqual({})
})
