export const motionKinds = ['page', 'list', 'card', 'dialog', 'menu', 'sheet', 'tooltip', 'toast', 'switch', 'chart', 'progress', 'pulse', 'tab', 'hover'] as const
export type MotionKind = typeof motionKinds[number]
export const easingCurves = {
  standard: [0.2, 0, 0, 1],
  emphasized: [0.2, 0, 0.1, 1],
  spring: [0.3, 1.45, 0.55, 1],
  linear: [0, 0, 1, 1],
}
export interface IMotionStep {
  readonly enabled: boolean
  readonly duration: number
  readonly delay: number
  readonly stagger: number
  readonly distance: number
  readonly scale: number
  readonly curve: ReadonlyArray<number>
}
export type MotionProfile = Partial<Record<MotionKind, IMotionStep>>
export interface IMotionEditor {
  readonly active: MotionProfile
  readonly saved: ReadonlyArray<{ readonly name: string; readonly steps: MotionProfile }>
}
export const emptyMotionEditor: IMotionEditor = { active: {}, saved: [] }
export const defaultStep: IMotionStep = {
  enabled: true, duration: 240, delay: 0, stagger: 20,
  distance: 8, scale: 0.98, curve: easingCurves.standard,
}
export const stepBounds = {
  duration: [1, 3000, 1], delay: [0, 2000, 1], stagger: [0, 250, 1],
  distance: [-80, 80, 1], scale: [0.5, 1.5, 0.01],
} as const
export type NumericStepKey = keyof typeof stepBounds

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readMotionProfile(value: unknown): MotionProfile | null {
  if (!isObject(value)) { return null }
  const profile: MotionProfile = {}
  for (const key of Object.keys(value)) {
    if (!motionKinds.some(kind => kind === key)) { return null }
    const step = value[key]
    if (!isObject(step) || typeof step.enabled !== 'boolean') { return null }
    for (const k of Object.keys(stepBounds) as NumericStepKey[]) {
      const n = step[k]
      const [min, max] = stepBounds[k]
      if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) { return null }
    }
    const curve = step.curve
    if (!Array.isArray(curve) || curve.length !== 4 ||
        !curve.every((n, i) => typeof n === 'number' && Number.isFinite(n) &&
          (i % 2 === 0 ? n >= 0 && n <= 1 : n >= -2 && n <= 3))) { return null }
    profile[key as MotionKind] = {
      enabled: step.enabled, duration: Number(step.duration), delay: Number(step.delay),
      stagger: Number(step.stagger), distance: Number(step.distance), scale: Number(step.scale), curve: [...curve],
    }
  }
  return profile
}

export function normalizeMotionEditor(value: unknown): IMotionEditor {
  if (!isObject(value)) { return emptyMotionEditor }
  const saved: Array<{name: string; steps: MotionProfile}> = []
  if (Array.isArray(value.saved)) {
    for (const item of value.saved.slice(0, 24)) {
      if (!isObject(item) || typeof item.name !== 'string' ||
          !item.name.trim() || item.name.length > 64) { continue }
      const steps = readMotionProfile(item.steps)
      if (steps && !saved.some(s => s.name === item.name)) { saved.push({ name: item.name, steps }) }
    }
  }
  return { active: readMotionProfile(value.active) || {}, saved }
}

export function motionPreset(name: 'calm' | 'standard' | 'expressive' | 'playful'): MotionProfile {
  const choice = {
    calm: { duration: 140, distance: 2, scale: 1, stagger: 8, curve: easingCurves.standard },
    standard: defaultStep,
    expressive: { duration: 360, distance: 14, scale: 0.94, stagger: 28, curve: easingCurves.emphasized },
    playful: { duration: 460, distance: 18, scale: 0.9, stagger: 40, curve: easingCurves.spring },
  }[name]
  const profile: MotionProfile = {}
  for (const kind of motionKinds) { profile[kind] = { ...defaultStep, ...choice } }
  return profile
}
