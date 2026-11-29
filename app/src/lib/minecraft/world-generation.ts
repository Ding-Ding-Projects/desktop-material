export interface IWorldGeneration {
  readonly x: number
  readonly z: number
  readonly width: number
  readonly depth: number
  readonly seed: string
  readonly format: 'folder' | 'zip'
}
