/**
 * Capa propia de edificios: volúmenes de azotea plana con luz de cielo y sol, oscurecimiento en la base,
 * oclusión entre vecinos (horneada en la malla) y sombra proyectada al suelo. Cada pared lleva un byte con la
 * paleta y la semilla del edificio, y el color de la familia de satélite; ver scripts/map/realismo/build-mallas.ts.
 */
import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl'
import {
  type BinHeader,
  cameraPosition,
  compileProgram,
  conCaja,
  fetchBin,
  matrixFor,
  NIEBLA_COLOR,
  NIEBLA_GLSL,
  type RenderArgs,
  setFog,
  visibleRanges,
} from './gl.ts'
import type { Quality } from './quality.ts'
import { muros, VENTANAS_GLSL } from './ventanas.ts'

/** Dirección del sol (hacia él), de 225 grados de azimut y 42 de la vertical. */
export const SUN: readonly [number, number, number] = [-0.47, -0.47, 0.747]
/** Las sombras proyectadas solo se dibujan de cerca: de lejos no se distinguen y cuestan el doble de triángulos. */
export const SHADOW_MIN_ZOOM = 15.3

interface BuildingsHeader extends BinHeader {
  vertices: number
}

const VERTEX = `#version 300 es
in vec3 a_pos; in vec4 a_nrm; in vec4 a_col; in vec2 a_muro;
uniform mat4 u_matrix; uniform vec3 u_sun;
out vec3 v_col; out vec2 v_uv; flat out float v_largo; flat out float v_pared; flat out int v_estilo;
// Casas blancas en su mayoría. La teja cae donde el satélite (Sentinel-2, en a_col) ve las azoteas más oscuras,
// cerca de una de cada cinco; el resto son blancas y algún gris claro.
const vec3 TEJAS[2] = vec3[2](vec3(0.68,0.38,0.28), vec3(0.74,0.47,0.34));
const vec3 CLARAS[4] = vec3[4](vec3(0.97,0.96,0.93), vec3(0.99,0.98,0.95), vec3(0.93,0.91,0.87), vec3(0.80,0.79,0.77));
const vec3 MUROS[4] = vec3[4](vec3(0.99,0.98,0.95), vec3(0.96,0.95,0.93), vec3(0.99,0.96,0.89), vec3(0.94,0.83,0.69));
${NIEBLA_COLOR}
${NIEBLA_GLSL}
void main() {
  gl_Position = u_matrix * vec4(a_pos, 1.0);
  vec3 n = normalize(a_nrm.xyz);
  int wi = int(floor(a_nrm.w * 127.0 + 0.5));
  int semilla = wi - (wi / 16) * 16;
  float seed = float(semilla) / 15.0;
  bool roof = n.z > 0.9;
  bool teja = dot(a_col.rgb, vec3(1.0 / 3.0)) < 187.0 / 255.0;
  vec3 azotea = teja ? TEJAS[(wi / 16) % 2] : CLARAS[(wi / 16) % 4];
  vec3 albedo = roof ? azotea * 0.92 : MUROS[semilla % 4] * 0.96;
  v_uv = vec2(a_muro.x, a_pos.z);
  v_largo = a_muro.y;
  v_pared = roof ? 0.0 : 1.0;
  // El modelo de ventana no sale de los mismos bits que el color: dos casas blancas no tienen por qué ser iguales.
  v_estilo = (semilla / 4 + wi / 16) % 5;
  float foot = roof ? 1.0 : mix(0.88, 1.04, smoothstep(0.0, 6.0, a_pos.z));
  float k = 0.94 + 0.12 * seed;
  if (!roof) k *= a_col.a;
  float d = max(dot(n, normalize(u_sun)), 0.0);
  vec3 sky = vec3(0.76, 0.76, 0.82) * (0.74 + 0.10 * n.z);
  vec3 sun = vec3(1.0, 0.89, 0.69) * 0.66 * d;
  v_col = mix(albedo * (sky + sun) * foot * k, NIEBLA, bruma(a_pos));
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_col; in vec2 v_uv; flat in float v_largo; flat in float v_pared; flat in int v_estilo; out vec4 o;
${VENTANAS_GLSL}
void main() {
  vec2 px = fwidth(v_uv);
  float w = v_pared > 0.5 ? ventana(v_uv, v_largo, 0.25, 99.0, v_estilo, px) : 0.0;
  o = vec4(mix(v_col, v_col * vec3(0.46, 0.54, 0.70), w), 1.0);
}`

const SHADOW_VERTEX = `#version 300 es
in vec3 a_pos; uniform mat4 u_matrix; uniform vec3 u_sun;
void main() { vec3 p = a_pos; p.xy -= u_sun.xy / u_sun.z * p.z; p.z = 0.05; gl_Position = u_matrix * vec4(p, 1.0); }`

const SHADOW_FRAGMENT = `#version 300 es
precision mediump float; out vec4 o;
void main() { o = vec4(0.18, 0.12, 0.24, 0.36); }`

export interface LayerHooks {
  quality: Quality
  /** La capa terminó de cargar y ya dibuja: las nativas equivalentes pueden ocultarse. */
  onReady: () => void
  /** La capa falló al montarse o al dibujar: se quita y vuelven las nativas. */
  onFail: (error: unknown) => void
  /** Acción que deja a MapLibre repintar sus máscaras tras la pasada de sombras; `null` si no se puede. */
  resetStencil: (() => void) | null
}

export function createBuildingsLayer(
  id: string,
  url: string,
  hooks: LayerHooks,
): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null
  let program: WebGLProgram | null = null
  let shadowProgram: WebGLProgram | null = null
  let vao: WebGLVertexArrayObject | null = null
  let header: BuildingsHeader | null = null
  const buffers: WebGLBuffer[] = []
  let failed = false

  const fail = (error: unknown): void => {
    if (failed) return
    failed = true
    hooks.onFail(error)
  }

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    async onAdd(map: MapLibreMap, context) {
      try {
        mapRef = map
        const g = context as WebGL2RenderingContext
        program = compileProgram(g, VERTEX, FRAGMENT)
        shadowProgram = compileProgram(g, SHADOW_VERTEX, SHADOW_FRAGMENT)
        const { buffer, header: h, offset } = await fetchBin<BuildingsHeader>(url)
        const n = h.vertices
        h.celdas = conCaja(h.celdas, new Float32Array(buffer, offset, n * 3), 3)
        header = h
        vao = g.createVertexArray()
        g.bindVertexArray(vao)
        let at = offset
        const upload = (
          type: number,
          bytes: number,
          name: string,
          size: number,
          normalized: boolean,
        ) => {
          const b = g.createBuffer()
          g.bindBuffer(g.ARRAY_BUFFER, b)
          g.bufferData(g.ARRAY_BUFFER, new Uint8Array(buffer, at, bytes), g.STATIC_DRAW)
          buffers.push(b)
          for (const p of [program, shadowProgram]) {
            if (!p) continue
            const loc = g.getAttribLocation(p, name)
            if (loc < 0) continue
            g.enableVertexAttribArray(loc)
            g.vertexAttribPointer(loc, size, type, normalized, bytes / n, 0)
          }
          at += bytes
        }
        // Mismas ubicaciones en los dos programas: la sombra solo lee la posición.
        g.bindAttribLocation(program, 0, 'a_pos')
        g.bindAttribLocation(shadowProgram, 0, 'a_pos')
        g.linkProgram(program)
        g.linkProgram(shadowProgram)
        upload(g.FLOAT, n * 12, 'a_pos', 3, false)
        upload(g.BYTE, n * 4, 'a_nrm', 4, true)
        upload(g.UNSIGNED_BYTE, n * 4, 'a_col', 4, true)
        const largos = g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER, largos)
        g.bufferData(
          g.ARRAY_BUFFER,
          muros(
            new Float32Array(buffer, offset, n * 3),
            new Int8Array(buffer, offset + n * 12, n * 4),
          ),
          g.STATIC_DRAW,
        )
        buffers.push(largos)
        const aMuro = g.getAttribLocation(program, 'a_muro')
        g.enableVertexAttribArray(aMuro)
        g.vertexAttribPointer(aMuro, 2, g.FLOAT, false, 0, 0)
        g.bindVertexArray(null)
        map.triggerRepaint()
        hooks.onReady()
      } catch (error) {
        fail(error)
      }
    },
    render(g, args) {
      if (failed || !vao || !program || !shadowProgram || !header || !mapRef) return
      try {
        const gl2 = g as WebGL2RenderingContext
        const matrix = matrixFor(args as unknown as RenderArgs, header)
        const sun = new Float32Array(SUN)
        gl2.useProgram(program)
        gl2.uniformMatrix4fv(gl2.getUniformLocation(program, 'u_matrix'), false, matrix)
        gl2.uniform3fv(gl2.getUniformLocation(program, 'u_sun'), sun)
        setFog(gl2, program, cameraPosition(mapRef, header), hooks.quality.level)
        gl2.enable(gl2.DEPTH_TEST)
        gl2.depthFunc(gl2.LEQUAL)
        gl2.depthMask(true)
        gl2.disable(gl2.CULL_FACE)
        gl2.bindVertexArray(vao)
        for (const r of visibleRanges(matrix, header.celdas, header.celda, 45)) {
          gl2.drawArrays(gl2.TRIANGLES, r.from, r.to - r.from)
        }
        if (
          hooks.quality.level >= 2 &&
          hooks.resetStencil &&
          (mapRef?.getZoom() ?? 0) >= SHADOW_MIN_ZOOM
        ) {
          // Sombra proyectada al suelo a lo largo del rayo del sol; el estarcido evita oscurecer dos veces donde se solapan.
          gl2.useProgram(shadowProgram)
          gl2.uniformMatrix4fv(gl2.getUniformLocation(shadowProgram, 'u_matrix'), false, matrix)
          gl2.uniform3fv(gl2.getUniformLocation(shadowProgram, 'u_sun'), sun)
          gl2.depthMask(false)
          gl2.enable(gl2.BLEND)
          // El alfa del lienzo no se toca: si baja, el fondo claro de la página se transparenta y la sombra sale clara.
          gl2.blendFuncSeparate(gl2.SRC_ALPHA, gl2.ONE_MINUS_SRC_ALPHA, gl2.ZERO, gl2.ONE)
          gl2.enable(gl2.STENCIL_TEST)
          gl2.stencilMask(0xff)
          gl2.clearStencil(0)
          gl2.clear(gl2.STENCIL_BUFFER_BIT)
          gl2.stencilFunc(gl2.NOTEQUAL, 1, 0xff)
          gl2.stencilOp(gl2.KEEP, gl2.KEEP, gl2.REPLACE)
          for (const r of visibleRanges(matrix, header.celdas, header.celda, 45, 40)) {
            gl2.drawArrays(gl2.TRIANGLES, r.from, r.to - r.from)
          }
          gl2.disable(gl2.STENCIL_TEST)
          gl2.disable(gl2.BLEND)
          gl2.depthMask(true)
          hooks.resetStencil()
        }
        gl2.bindVertexArray(null)
      } catch (error) {
        fail(error)
      }
    },
    onRemove(_map, context) {
      for (const b of buffers) context.deleteBuffer(b)
    },
  }
}
