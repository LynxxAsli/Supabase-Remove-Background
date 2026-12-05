import type { SupabaseClient } from "@supabase/supabase-js"

export interface Model {
  label?: string
  /** Download size, for progress bars. */
  bytes?: number
  url: string
  /** The side the model works at (320, 512, 1024). */
  size: number
  /** "square": squash to size×size. "short": keep the shape, shorter side = size. */
  fit: "square" | "short"
  mean: readonly number[]
  std: readonly number[]
  /** Spread the model's answer over the full 0..1 range (U²-Net needs it). */
  stretch: boolean
  license?: string
}

export type ModelKey = "fast" | "quality" | "portrait"
export type FrameKey = "original" | "subject" | "square" | "2x2" | "1x1" | "passport"
export interface Frame {
  key?: string
  label?: string
  width?: number
  height?: number
  aspect?: number
}

export type Background = "transparent" | "blur" | (string & {}) | Blob | ImageBitmap | HTMLImageElement | HTMLCanvasElement

export interface CutoutOptions {
  model: ModelKey | Model
  background: Background
  frame: FrameKey | Frame
  padding: number
  format: "webp" | "png" | "jpeg"
  quality: number
  maxSide: number
  clean: boolean
  blur: number
}

export interface Progress {
  /** "runtime" → "download" (with loaded/total bytes) → "start" → "cutting" → "done" */
  stage: "runtime" | "download" | "start" | "cutting" | "done"
  loaded?: number
  total?: number
}

export interface RunOptions {
  name?: string
  onProgress?: (info: Progress) => void
  /** Your own copy of onnxruntime-web, instead of the one from jsDelivr. */
  ort?: unknown
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
  coverage: number
}

export interface Cut {
  image: OffscreenCanvas | HTMLCanvasElement
  mask: OffscreenCanvas | HTMLCanvasElement
  alpha: Uint8ClampedArray
  width: number
  height: number
  box: Box | null
  found: boolean
  name: string
  bytes: number
  model: string
}

export interface CutoutResult {
  file: File
  name: string
  type: string
  width: number
  height: number
  before: number
  after: number
  found: boolean
  box: Box | null
  model: string
  note: string
}

export interface Plan {
  width: number
  height: number
  scale: number
  dx: number
  dy: number
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const MODELS: Readonly<Record<ModelKey, Readonly<Model>>>
export const FRAMES: Readonly<Record<FrameKey, Readonly<Frame>>>
export const DEFAULTS: Readonly<CutoutOptions>
export const ORT_VERSION: string

export function cutoutName(name: string, ext: string, suffix?: string): string
export function formatBytes(n: number): string
export function fitSize(width: number, height: number, maxSide: number): { width: number; height: number }
export function resolveModel(model: ModelKey | Model | string): Model
export function resolveFrame(frame: FrameKey | Frame | string | null | undefined): Frame
export function inputSize(model: Pick<Model, "size" | "fit">, width: number, height: number): { width: number; height: number }
export function toTensorData(pixels: ArrayLike<number>, width: number, height: number, model: Pick<Model, "mean" | "std">, channels?: number): Float32Array
export function toAlpha(values: ArrayLike<number>, count: number, options?: { stretch?: boolean; clean?: boolean }): Uint8ClampedArray
export function subjectBox(alpha: ArrayLike<number>, width: number, height: number, threshold?: number): Box | null
export function planOutput(
  srcWidth: number,
  srcHeight: number,
  box: Box | null,
  options?: { frame?: FrameKey | Frame | string; padding?: number; maxSide?: number },
): Plan
export function visibleRect(plan: Plan, srcWidth: number, srcHeight: number): { source: Rect; dest: Rect } | null
export function effectiveBackground<T>(background: T | string | null | undefined, format: string): T | string

export function preloadModel(model?: ModelKey | Model, options?: Pick<RunOptions, "onProgress" | "ort">): Promise<void>
export function segment(input: File | Blob, options?: Partial<CutoutOptions> & RunOptions): Promise<Cut>
export function compose(cut: Cut, options?: Partial<CutoutOptions>): Promise<CutoutResult>
export function removeBackground(input: File | Blob, options?: Partial<CutoutOptions> & RunOptions): Promise<CutoutResult>
export function uploadCutout(
  supabase: SupabaseClient,
  bucket: string,
  path: string,
  file: File | Blob,
  options?: Partial<CutoutOptions> & RunOptions & { upsert?: boolean; cacheControl?: string },
): Promise<{ path: string; publicUrl: string; result: CutoutResult }>
