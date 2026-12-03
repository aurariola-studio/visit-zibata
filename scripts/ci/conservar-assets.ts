/**
 * Antes de publicar, suma a `dist/assets` los archivos de la versión publicada que la nueva ya no trae. Sin ellos,
 * una pestaña abierta o una reversión piden un archivo que no está, y el navegador guarda un año ese "no
 * encontrado".
 *
 * Cada publicación deja en `assets-publicados.json` los nombres y la huella de sus archivos, y la siguiente la lee
 * del propio sitio. Se conserva una sola versión atrás. Nada de esto puede impedir publicar: si algo falla, avisa y
 * sigue.
 *
 * Uso: node scripts/ci/conservar-assets.ts [dist] [sitio]
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const LISTA = 'assets-publicados.json'
// Lo único que se trae de vuelta: archivos con huella en el nombre, sin carpetas y nada que se abra como página.
const NOMBRE = /^[\w-][\w.-]*-[\w-]{8}\.(js|css|woff2?)$/

type Huellas = Record<string, string>
interface Lista {
  propios: Huellas
  anteriores: Huellas
}

const [dist = 'dist', sitio = 'https://visitzibata.com/'] = process.argv.slice(2)
const carpeta = join(dist, 'assets')
const huella = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const avisar = (que: string, error: unknown) =>
  console.log(`::warning::${que}: ${error instanceof Error ? error.message : String(error)}`)

async function bajar(ruta: string): Promise<Buffer> {
  const respuesta = await fetch(new URL(ruta, sitio.replace(/\/?$/, '/')), {
    signal: AbortSignal.timeout(20_000),
  })
  if (!respuesta.ok) throw new Error(`respuesta ${respuesta.status} en ${ruta}`)
  return Buffer.from(await respuesta.arrayBuffer())
}

const propios: Huellas = Object.fromEntries(
  readdirSync(carpeta).map((nombre) => [nombre, huella(readFileSync(join(carpeta, nombre)))]),
)
const anteriores: Huellas = {}
const anotar = () => writeFileSync(join(dist, LISTA), JSON.stringify({ propios, anteriores }))

// La lista propia va primero: si el paso se corta a medias, la siguiente publicación todavía la encuentra.
anotar()
try {
  const publicada = JSON.parse((await bajar(LISTA)).toString()) as Lista
  const faltan = (lista: Huellas) =>
    Object.entries(lista).filter(([nombre]) => !(nombre in propios))
  // Publicar otra vez la misma versión no puede borrar la de antes.
  let lote = faltan(publicada.propios)
  if (lote.length === 0) lote = faltan(publicada.anteriores)
  for (const [nombre, esperada] of lote) {
    try {
      if (!NOMBRE.test(nombre)) throw new Error('nombre no admitido')
      const bytes = await bajar(`assets/${nombre}`)
      if (huella(bytes) !== esperada) throw new Error('la huella no coincide')
      writeFileSync(join(carpeta, nombre), bytes, { flag: 'wx' })
      anteriores[nombre] = esperada
    } catch (error) {
      avisar(`No se conserva ${nombre}`, error)
    }
  }
} catch (error) {
  avisar('No se conservan archivos de la versión publicada', error)
}

anotar()
console.log(`Archivos de la versión anterior conservados: ${Object.keys(anteriores).length}`)
