import { IMotionEditor, motionKinds } from '../../models/motion-profile'
import {
  MotionLevelPreference,
  MotionSurface,
  MotionSurfaceSwitches,
  ResolvedMotionLevel,
  motionDurations,
  normalizeMotionSpeed,
  motionSurfaces,
  resolveMotionLevel,
} from '../../models/motion-settings'

/** The body attributes and custom properties this module owns. */
export const MotionBodyAttributes = [
  'data-dm-motion',
  'data-dm-motion-preference',
  'data-dm-motion-off',
  'data-dm-motion-edited',
  'data-dm-motion-disabled',
] as const

export const MotionCustomProperties = [
  '--dm-motion-short',
  '--dm-motion-medium',
  '--dm-motion-long',
] as const

const ReducedMotionQuery = '(prefers-reduced-motion: reduce)'

/**
 * The operating system's preference only. This deliberately does not read the
 * body attribute (unlike `prefersReducedMotion` in `ripple.ts`), because the
 * body attribute is the output of this module.
 */
export function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  try {
    return window.matchMedia(ReducedMotionQuery).matches
  } catch {
    return false
  }
}

/**
 * Subscribe to operating-system changes so motion follows the moment someone
 * flips "Show animations in Windows". Returns an unsubscribe function.
 */
export function onSystemMotionPreferenceChanged(
  callback: () => void
): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }
  let query: MediaQueryList
  try {
    query = window.matchMedia(ReducedMotionQuery)
  } catch {
    return () => {}
  }
  const listener = () => callback()
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }
  return () => {}
}

export interface IMotionAppearance {
  readonly motion: MotionLevelPreference
  readonly motionEditor?: IMotionEditor
  readonly motionSpeed: number
  readonly motionSurfaces: MotionSurfaceSwitches
}

export interface IAppliedMotion {
  readonly level: ResolvedMotionLevel
  readonly offSurfaces: ReadonlyArray<MotionSurface>
}

/**
 * Write the resolved motion state onto `<body>`:
 *
 * - `data-dm-motion`: `full`, `calm` or `reduced`. Every existing
 *   `body[data-dm-motion='reduced']` rule keeps working unchanged.
 * - `data-dm-motion-preference`: what the person chose, for diagnostics.
 * - `data-dm-motion-off`: space-separated surfaces that take the reduced path.
 * - `--dm-motion-short|medium|long`: durations stylesheets consume.
 */
export function applyMotionToBody(
  body: HTMLElement,
  appearance: IMotionAppearance,
  systemReduced: boolean = systemPrefersReducedMotion()
): IAppliedMotion {
  const level = resolveMotionLevel(appearance.motion, systemReduced)
  const durations = motionDurations(level, appearance.motionSpeed)
  const offSurfaces = motionSurfaces.filter(
    surface => appearance.motionSurfaces[surface] === false
  )

  const edited = appearance.motionEditor?.active ?? {}
  body.setAttribute('data-dm-motion-edited', Object.keys(edited).join(' '))
  body.setAttribute('data-dm-motion-disabled', motionKinds.filter(kind => edited[kind]?.enabled === false).join(' '))
  for (const kind of motionKinds) {
    const step = edited[kind]
    const prefix = '--dm-edit-' + kind + '-'
    if (!step) {
      clearKind(body, prefix)
      continue
    }
    const enabled = step.enabled && level !== 'reduced'
    const speed = normalizeMotionSpeed(appearance.motionSpeed) * (level === 'calm' ? 1.5 : 1)
    body.style.setProperty(prefix + 'duration', enabled ? Math.max(1, Math.round(step.duration / speed)) + 'ms' : '0.01ms')
    body.style.setProperty(prefix + 'delay', enabled ? step.delay / speed + 'ms' : '0ms')
    body.style.setProperty(prefix + 'stagger', enabled ? step.stagger / speed + 'ms' : '0ms')
    body.style.setProperty(prefix + 'distance', enabled ? step.distance + 'px' : '0px')
    body.style.setProperty(prefix + 'scale', enabled ? String(step.scale) : '1')
    body.style.setProperty(prefix + 'curve', 'cubic-bezier(' + step.curve.join(',') + ')')
  }
  body.setAttribute('data-dm-motion', level)
  body.setAttribute('data-dm-motion-preference', appearance.motion)
  if (offSurfaces.length > 0) {
    body.setAttribute('data-dm-motion-off', offSurfaces.join(' '))
  } else {
    body.removeAttribute('data-dm-motion-off')
  }
  body.style.setProperty('--dm-motion-short', `${durations.short}ms`)
  body.style.setProperty('--dm-motion-medium', `${durations.medium}ms`)
  body.style.setProperty('--dm-motion-long', `${durations.long}ms`)

  return { level, offSurfaces }
}

function clearKind(body: HTMLElement, prefix: string) {
  for (const field of ['duration', 'delay', 'stagger', 'distance', 'scale', 'curve']) {
    body.style.removeProperty(prefix + field)
  }
}

export function clearMotionFromBody(body: HTMLElement) {
  for (const kind of motionKinds) { clearKind(body, '--dm-edit-' + kind + '-') }
  for (const attribute of MotionBodyAttributes) {
    body.removeAttribute(attribute)
  }
  for (const property of MotionCustomProperties) {
    body.style.removeProperty(property)
  }
}

/**
 * True when `surface` should animate right now. Components that drive motion
 * from script (charts, celebrations) ask this instead of reading media queries.
 */
export function isMotionEnabledFor(
  surface: MotionSurface,
  body: HTMLElement | null = typeof document === 'undefined'
    ? null
    : document.body
): boolean {
  if (body === null) {
    return !systemPrefersReducedMotion()
  }
  if (body.getAttribute('data-dm-motion') === 'reduced') {
    return false
  }
  const off = (body.getAttribute('data-dm-motion-off') ?? '').split(' ')
  if (off.includes(surface)) {
    return false
  }
  return !systemPrefersReducedMotion()
}
