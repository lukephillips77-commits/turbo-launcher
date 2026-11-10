import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { VersionJson } from '../install/minecraft'
import { rulesAllow } from '../install/minecraft'

export async function extractNatives(
  gameDir: string,
  version: VersionJson,
  nativesDir: string,
): Promise<string> {
  fs.mkdirSync(nativesDir, { recursive: true })
  for (const lib of version.libraries) {
    if (!rulesAllow(lib)) continue
    const nativeKey = lib.natives?.osx
    if (!nativeKey || !lib.downloads?.classifiers?.[nativeKey]) continue
    const artifact = lib.downloads.classifiers[nativeKey]
    const jarPath = path.join(gameDir, 'libraries', artifact.path)
    if (!fs.existsSync(jarPath)) continue
    await unzipNatives(jarPath, nativesDir)
  }
  return nativesDir
}

function unzipNatives(jarPath: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Extract only native binaries; skip META-INF
    const child = spawn(
      'unzip',
      ['-o', '-q', jarPath, '-d', dest, '-x', 'META-INF/*', 'META-INF/**'],
      { stdio: 'ignore' },
    )
    child.on('error', reject)
    child.on('close', (code) => {
      // unzip returns 1 if some files were skipped / already exist — treat as ok if dest has files
      if (code === 0 || code === 1) resolve()
      else reject(new Error(`unzip natives failed (${code}) for ${jarPath}`))
    })
  })
}
