/**
 * La tabla de la última medición de Lighthouse, para el resumen del flujo (`lighthouse.yml`).
 * Lee los informes que deja `lhci upload` en `lighthouse-informes/` y escribe Markdown en la salida.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

interface Entrada {
  url: string
  isRepresentativeRun: boolean
  jsonPath: string
  summary: Record<string, number>
}

const carpeta = process.argv[2] ?? 'lighthouse-informes'
const manifiesto = join(carpeta, 'manifest.json')

if (!existsSync(manifiesto)) {
  console.log('Lighthouse no dejó informes.')
} else {
  const entradas = JSON.parse(readFileSync(manifiesto, 'utf8')) as Entrada[]
  console.log('| Página | Velocidad | Accesibilidad | Buenas prácticas | SEO | LCP | CLS |')
  console.log('|---|---|---|---|---|---|---|')
  for (const entrada of entradas.filter((e) => e.isRepresentativeRun)) {
    const { audits } = JSON.parse(readFileSync(entrada.jsonPath, 'utf8')) as {
      audits: Record<string, { displayValue?: string }>
    }
    const nota = (clave: string) => Math.round((entrada.summary[clave] ?? 0) * 100)
    console.log(
      `| ${new URL(entrada.url).pathname} | ${nota('performance')} | ${nota('accessibility')} | ${nota('best-practices')} | ${nota('seo')} | ${audits['largest-contentful-paint']?.displayValue ?? ''} | ${audits['cumulative-layout-shift']?.displayValue ?? ''} |`,
    )
  }
  console.log(
    '\nEl runner no tiene tarjeta gráfica: el mapa se dibuja por programa y la guía apaga el realismo. La velocidad y el LCP sirven para comparar entre publicaciones, no como lo que ve un teléfono.',
  )
}
