export interface IWorldGeneration {
  readonly width: number
  readonly depth: number
  readonly seed: string
  readonly format: 'folder' | 'zip'
}
