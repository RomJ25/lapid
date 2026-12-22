import type { XY } from '../atlas/boundaries'
export function clamp(n: number, min: number, max: number): number
type Camera = {
  surface: (p: XY, base?: boolean) => XY
  rot: number
  tilt: number
  scale: number
}
export class Relief {
  constructor(canvas: HTMLCanvasElement)
  ready: boolean
  movingQuality: number
  heightScale: number
  pitch: number
  rotation: number
  zoom: number
  shift: XY
  rim: Path2D
  cam: Camera
  load(asset: (name: string) => string): Promise<void>
  camera(w: number, h: number, pose?: import('./flight').Pose): Camera
  render(w: number, h: number, fast?: boolean): void
  background(canvas: HTMLCanvasElement, fast: boolean): void
  hitTest(x: number, y: number): number
}
