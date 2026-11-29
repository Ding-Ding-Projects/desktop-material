import { createHash } from 'crypto'
import { join } from 'path'
import { getPath } from '../ui/main-process-proxy'
import { DrawingRecord, isDrawingRecord } from './drawing-record'
import { DedicatedSettingStore } from './stores/dedicated-setting-store'

export type DrawingChange =
  | 'Add drawing stroke'
  | 'Clear drawing'
  | 'Undo drawing edit'
  | 'Redo drawing edit'

function normalizeDrawing(record: DrawingRecord): DrawingRecord {
  return {
    cursor: record.cursor,
    marks: record.marks.map(mark =>
      mark === null
        ? null
        : {
            tool: mark.tool,
            color: mark.color,
            size: mark.size,
            points: mark.points.map(([x, y, time]) => [x, y, time]),
          }
    ),
  }
}

/** Audit history for one local drawing. The live drawing stays in its current store. */
export class DrawingHistory {
  private readonly documentId: string
  private store: DedicatedSettingStore<DrawingRecord> | null = null
  private tail = Promise.resolve()

  public constructor(storageKey: string) {
    this.documentId = createHash('sha256').update(storageKey).digest('hex')
  }

  public record(
    previous: DrawingRecord,
    next: DrawingRecord,
    action: DrawingChange
  ): void {
    this.tail = this.tail
      .then(async () => {
        if (this.store === null) {
          const userData = await getPath('userData')
          this.store = new DedicatedSettingStore({
            repositoryPath: join(userData, 'drawing-history', this.documentId),
            ownershipRootPath: userData,
            seed: previous,
            validate: isDrawingRecord,
            normalize: normalizeDrawing,
            initializationMessage: 'Record initial drawing state',
            maxFileBytes: 8_000_000,
          })
        }
        // Catch up from an interrupted archive without replacing live storage.
        await this.store.set(previous, 'Recover prior drawing state')
        await this.store.set(next, action)
      })
      .catch(() => {
        this.store = null
        log.warn('Could not record a saved drawing revision in local history.')
      })
  }
}
