#!/usr/bin/env node

import { runGraphData } from './graph-data/commands'

runGraphData(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'graph:data failed'}\n`)
  process.exitCode = 1
})
