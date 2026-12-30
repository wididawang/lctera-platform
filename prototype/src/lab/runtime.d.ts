export type Frame = {
  right: number[], up: number[], eye: number[], center: number[]
  w: number, h: number, unit: number, zScale: number
}
export type Part = { group: string, name: string, id: number, index: number }
export type Scene = {
  mode: 'full' | 'split', solo: string | null, spread: number, scheme: number
  finish: boolean, blade: number, weather: string, params: {load: number}
  picked: Part | null, auto: boolean
}
interface Renderer {
  gl?: WebGL2RenderingContext
  lowPower?: boolean
  restore?: number
  size(width:number, height:number):void
  draw(frame:Frame, scene:Scene, pick?:[number,number]):Part | undefined
}
export function labRuntime(stage:HTMLElement, data:unknown): {
  assembly: {
    layout(scene:Scene):void
    frame(scene:Scene, visit:(x:number, y:number, z:number)=>void):void
    parts: Map<number, {group:string}>
    allowedHere(id:number, scene:Scene):boolean
  }
  CADView: new(canvas:HTMLCanvasElement) => Renderer
  SoftView: new(canvas:HTMLCanvasElement) => Renderer
}
