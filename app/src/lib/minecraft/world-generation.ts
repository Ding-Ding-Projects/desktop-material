export interface IWorldGeneration {
  readonly version: string
  readonly preset: string
  readonly flatPreset: string
  readonly biome: string
  readonly structures: boolean
  readonly hardcore: boolean
  readonly difficulty: string
  readonly mode: string
  readonly x: number
  readonly z: number
  readonly width: number
  readonly depth: number
  readonly seed: string
  readonly format: 'folder' | 'zip'
}
export interface IGenerationCatalog {
  readonly version: string
  readonly java: number
  readonly presets: ReadonlyArray<string>
  readonly flatPresets: ReadonlyArray<string>
  readonly biomes: ReadonlyArray<string>
}
