import type { XY } from '../atlas/boundaries'
export function clamp(n: number, min: number, max: number): number
type Camera = {
  surface: (p: XY, base?: boolean) => XY
  w: number
  h: number
  rot: number
  tilt: number
  scale: number
}
export class Relief {
  constructor(canvas: HTMLCanvasElement)
  ready: boolean
  missing: string[]
  movingQuality: number
  overhead: boolean
  heightScale: number
  pitch: number
  rotation: number
  zoom: number
  shift: XY
  rim: Path2D
  cam: Camera
  load(asset: (name: string) => string): Promise<void>
  copyTo(canvas: HTMLCanvasElement): Relief
  camera(w: number, h: number, pose?: import('./flight').Pose): Camera
  render(w: number, h: number, fast?: boolean, density?: number): void
  background(canvas: HTMLCanvasElement, fast: boolean, printing?: boolean): void
  hitTest(x: number, y: number, surfaceOnly?: boolean): number
}
