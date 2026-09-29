#!/usr/bin/env node
import { runReadingData } from './reading-data/commands'

runReadingData(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'reading:data failed'}\n`)
  process.exitCode = 1
})
