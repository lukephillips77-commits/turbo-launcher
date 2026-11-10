import fs from 'node:fs'
import path from 'node:path'
import { resolveTurboClientJar } from '../paths'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'

export function ensureTurboMod(gameDir: string, emit: ProgressEmitter): string {
  const progress = makeProgress(emit)
  progress('mod', 10, 'Locating TurboClient jar…')
  const source = resolveTurboClientJar()
  if (!source) {
    throw new Error(
      'TurboClient jar not found. Expected ../turbo-client/build/libs/TurboClient-0.1.0.jar',
    )
  }
  const modsDir = path.join(gameDir, 'mods')
  fs.mkdirSync(modsDir, { recursive: true })

  // Remove older TurboClient jars to avoid duplicates
  for (const file of fs.readdirSync(modsDir)) {
    if (/^TurboClient-.*\.jar$/i.test(file)) {
      fs.rmSync(path.join(modsDir, file), { force: true })
    }
  }

  const dest = path.join(modsDir, path.basename(source).replace('-dev', ''))
  fs.copyFileSync(source, dest)
  progress('mod', 100, 'TurboClient installed', dest)
  return dest
}
