import { resolve } from 'node:path'

import {
  workSlugSchema,
  workSnapshotInputSchema
} from '../../app/features/graph/work-snapshot.schema'
import { toCytoscapeElements } from '../../app/features/graph/cytoscape-elements'
import { projectGraph } from '../../app/features/graph/projection'
import { toWorkGraphDTO } from '../../server/features/works/work-graph.mapper'

export interface PortableSnapshotRecord {
  work: {
    id: string
    slug: string
  }
  snapshot: {
    id: string
    version: number
    payload: unknown
  }
}

export interface PortableWorkPaths {
  slug: string
  directory: string
  snapshot: string
  cytoscape: string
}

export interface PortableWorkExport extends PortableWorkPaths {
  snapshotJson: string
  cytoscapeJson: string
}

const formatJson = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

export function resolvePortableWorkPaths(slugInput: string, dataRoot: string): PortableWorkPaths {
  const slug = workSlugSchema.safeParse(slugInput)
  if (!slug.success) throw new Error(`Invalid data slug: ${slugInput}`)

  const directory = resolve(dataRoot, slug.data)
  return {
    slug: slug.data,
    directory,
    snapshot: resolve(directory, 'snapshot.json'),
    cytoscape: resolve(directory, 'cytoscape.json')
  }
}

export function createPortableWorkExport(
  record: PortableSnapshotRecord,
  expectedSlug: string,
  dataRoot: string
): PortableWorkExport {
  const paths = resolvePortableWorkPaths(expectedSlug, dataRoot)
  const snapshot = workSnapshotInputSchema.parse(record.snapshot.payload)
  if (record.work.slug !== paths.slug || snapshot.work.slug !== paths.slug) {
    throw new Error(`Snapshot slug ${snapshot.work.slug} does not match requested slug ${paths.slug}`)
  }

  const publicGraph = toWorkGraphDTO(
    record.work.id,
    record.snapshot.id,
    record.snapshot.version,
    snapshot
  )
  const projectedGraph = projectGraph(publicGraph, {
    mode: 'full',
    unit: publicGraph.work.totalUnits
  })
  const elements = toCytoscapeElements(projectedGraph, { layoutMode: 'faction' })

  return {
    ...paths,
    snapshotJson: formatJson(snapshot),
    cytoscapeJson: formatJson(elements)
  }
}
