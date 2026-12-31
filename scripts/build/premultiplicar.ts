/**
 * MapLibre premultiplica en JavaScript el mosaico de texturas de cada tesela, con una división y un
 * redondeo por canal (`premultiplyAlpha`). Con césped, tierra y grano eso llegaba a un tercio de los
 * cuadros lentos al acercar. Al compilar se cambia por la misma cuenta con enteros, que da los mismos
 * bytes en una décima parte del tiempo. Si una versión nueva de MapLibre cambia esa función, la
 * compilación y la prueba fallan.
 */
import type { Plugin } from 'vite'

export const ORIGINAL =
  /function ([\w$]+)\(([\w$]+)\)\{let ([\w$]+)=new Uint8Array\(\2\.length\);for\(let ([\w$]+)=0;\4<\2\.length;\4\+=4\)\{let ([\w$]+)=\2\[\4\+3\];\3\[\4\+0\]=Math\.round\(\2\[\4\+0\]\*\5\/255\),\3\[\4\+1\]=Math\.round\(\2\[\4\+1\]\*\5\/255\),\3\[\4\+2\]=Math\.round\(\2\[\4\+2\]\*\5\/255\),\3\[\4\+3\]=\5\}return \3\}/

// (x + (x >> 8)) >> 8, con x = canal * alfa + 128, es round(canal * alfa / 255) exacto.
const rapida = (nombre: string) =>
  `function ${nombre}(d){const o=new Uint8Array(d.length);for(let i=0;i<d.length;i+=4){const a=d[i+3];if(a===0)continue;let r=d[i],g=d[i+1],b=d[i+2];if(a!==255){r=r*a+128;g=g*a+128;b=b*a+128;r=(r+(r>>8))>>8;g=(g+(g>>8))>>8;b=(b+(b>>8))>>8}o[i]=r;o[i+1]=g;o[i+2]=b;o[i+3]=a}return o}`

export function conPremultiplicadoRapido(codigo: string): string {
  if (!ORIGINAL.test(codigo)) throw new Error('MapLibre cambió premultiplyAlpha')
  return codigo.replace(ORIGINAL, (_, nombre: string) => rapida(nombre))
}

export function premultiplicarRapido(): Plugin {
  return {
    name: 'zibata-premultiplicar',
    apply: 'build',
    transform(codigo, id) {
      if (!id.replaceAll('\\', '/').endsWith('maplibre-gl/dist/maplibre-gl-shared.mjs')) return
      return { code: conPremultiplicadoRapido(codigo), map: null }
    },
  }
}
