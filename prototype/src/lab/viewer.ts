import { labRuntime, type Frame, type Part, type Scene } from './runtime.js'

export type View = {
  yaw: number, pitch: number, zoom: number, spread: number,
  scheme: number, group: string, panX: number, panY: number
}

export async function readModel(code: string, signal: AbortSignal) {
  const embedded = document.getElementById('model-' + code)
  if (embedded) return JSON.parse(embedded.textContent || '')
  const response = await fetch('./models/' + code + '.json', { signal })
  if (!response.ok) throw Error('Model HTTP ' + response.status)
  return response.json()
}

// Fit the actual instance bounds after the laboratory has applied the
// selected tube bank, group filter and per-component explosion vectors.
function project(assembly: ReturnType<typeof labRuntime>['assembly'], scene: Scene,
                 view: View, w: number, h: number): Frame {
  const {yaw, pitch, zoom, panX, panY} = view
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
  const right = [cy, sy, 0], up = [-sy*sp, cy*sp, cp], eye = [sy*cp, -cy*cp, sp]
  let left = Infinity, bottom = Infinity, far = Infinity
  let top = -Infinity, near = -Infinity, end = -Infinity
  assembly.layout(scene)
  // The split frame at 0% also excludes meshes belonging to other schemes.
  assembly.frame({...scene, mode:'split'}, (x,y,z) => {
    const u = cy*x + sy*y, v = up[0]*x + up[1]*y + cp*z, d = eye[0]*x + eye[1]*y + sp*z
    left = Math.min(left,u); end = Math.max(end,u)
    bottom = Math.min(bottom,v); top = Math.max(top,v)
    far = Math.min(far,d); near = Math.max(near,d)
  })
  const unit = .95 * zoom * Math.min(w/(end-left), h/(top-bottom))
  if (!Number.isFinite(unit) || unit <= 0) throw Error('Empty model bounds')
  const tx = (left+end)*.5 - panX/unit, ty = (bottom+top)*.5 + panY/unit
  const center = right.map((x,i) => x*tx + up[i]*ty + eye[i]*(near+far)*.5)
  return { w, h, right, up, eye, center, unit, zScale:-1/Math.max(1000,(near-far)*.55) }
}

export function mountViewer(stage: HTMLElement, data: unknown, view: View, onReady: () => void, onError: () => void) {
  const {assembly, CADView, SoftView} = labRuntime(stage, data)
  const scene: Scene = {
    finish:true, blade:0, weather:'sun', params:{load:80}, picked:null, auto:false,
    mode:'full', solo:null, spread:0, scheme:view.scheme
  }
  let canvas: HTMLCanvasElement
  let renderer: InstanceType<typeof CADView> | undefined
  let frame: Frame | undefined
  let raf = 0, closed = false
  const observer = new ResizeObserver(invalidate)

  function release() {
    if (canvas) {
      canvas.removeEventListener('webglcontextlost', fallback)
      canvas.remove()
    }
    clearTimeout(renderer?.restore)
    const gl = renderer?.gl
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    renderer = undefined
    frame = undefined
  }
  function replace(software: boolean) {
    release()
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    stage.append(canvas)
    if (!software) canvas.addEventListener('webglcontextlost', fallback)
    renderer = software ? new SoftView(canvas) : new CADView(canvas)
    canvas.dataset.renderer = software ? 'canvas' : 'webgl2'
  }
  function fallback() {
    if (closed) return
    try {
      replace(true)
      invalidate()
    } catch { dispose(); onError() }
  }
  function redraw() {
    raf = 0
    const w = stage.clientWidth, h = stage.clientHeight
    if (!renderer || !w || !h) return
    try {
      if (w !== frame?.w || h !== frame.h) {
        const budget = renderer.lowPower ? 1100000 : 3200000
        const k = Math.min(Math.max(1.6,devicePixelRatio), 2, Math.sqrt(budget/(w*h)), 4096/w, 4096/h)
        renderer.size(Math.round(w*k),Math.round(h*k))
      }
      scene.solo = view.group || null
      scene.spread = view.spread/100
      scene.scheme = view.scheme
      scene.mode = scene.solo || scene.spread ? 'split' : 'full'
      const initial = !frame
      frame = project(assembly,scene,view,w,h)
      renderer.draw(frame,scene)
      if (initial) onReady()
    } catch {
      if (renderer.gl) fallback()
      else { dispose(); onError() }
    }
  }
  function invalidate() {
    if (!closed && !raf) raf = requestAnimationFrame(redraw)
  }
  function groups(scheme: number) {
    const allowed = new Set<string>()
    for (const [id,part] of assembly.parts) {
      if (assembly.allowedHere(id,{...scene,scheme})) allowed.add(part.group)
    }
    return allowed
  }
  function pick(pos?: [number,number]): Part | null {
    scene.picked = pos && frame && renderer ? renderer.draw(frame,scene,pos) ?? null : null
    if (scene.mode === 'split') invalidate()
    return scene.picked
  }
  function dispose() {
    closed = true
    observer.disconnect()
    cancelAnimationFrame(raf)
    release()
  }
  try { replace(false) } catch { fallback() }
  if (!closed) {
    observer.observe(stage)
    invalidate()
  }
  return { dispose, invalidate, groups, pick }
}
