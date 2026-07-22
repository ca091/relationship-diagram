import { workGraphSchema, type WorkGraphDTO } from '../../../app/features/graph/graph.schema'
import { workSnapshotInputSchema } from '../../../app/features/graph/work-snapshot.schema'

export function toWorkGraphDTO(
  workId: string,
  snapshotId: string,
  version: number,
  payload: unknown
): WorkGraphDTO {
  const snapshot = workSnapshotInputSchema.parse(payload)

  return workGraphSchema.parse({
    schemaVersion: 2,
    work: { id: workId, ...snapshot.work },
    revision: { id: snapshotId, version },
    factions: snapshot.factions,
    characters: snapshot.characters,
    relationships: snapshot.relationships,
    layouts: snapshot.layouts
  })
}
