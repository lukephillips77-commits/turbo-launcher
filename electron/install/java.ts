import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { downloadFile } from './download'
import { getCacheDir, getJavaDir, isAppleSilicon } from '../paths'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'

/** Temurin 8 JRE macOS x64 — runs under Rosetta on Apple Silicon. */
const TEMURIN_8_MAC_X64 =
  'https://api.adoptium.net/v3/binary/latest/8/ga/mac/x64/jre/hotspot/normal/eclipse?project=jdk'

export function resolveBundledJavaBin(): string | null {
  const root = getJavaDir()
  if (!fs.existsSync(root)) return null
  const entries = fs.readdirSync(root)
  for (const entry of entries) {
    const candidate = path.join(root, entry, 'Contents', 'Home', 'bin', 'java')
    if (fs.existsSync(candidate)) return candidate
  }
  // Flat layout fallback
  const flat = path.join(root, 'bin', 'java')
  if (fs.existsSync(flat)) return flat
  return null
}

async function extractTarball(archive: string, dest: string): Promise<void> {
  fs.mkdirSync(dest, { recursive: true })
  await new Promise<void>((resolve, reject) => {
    const child = spawn('tar', ['-xzf', archive, '-C', dest], { stdio: 'ignore' })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`tar exited ${code}`))
    })
  })
}

export async function ensureJava8(emit: ProgressEmitter): Promise<string> {
  const progress = makeProgress(emit)
  const existing = resolveBundledJavaBin()
  if (existing) {
    progress('java', 100, 'Java 8 ready', existing)
    return existing
  }

  progress('java', 5, 'Downloading Java 8 (x64)…', isAppleSilicon() ? 'Will run under Rosetta' : undefined)
  const cache = getCacheDir()
  const archive = path.join(cache, 'temurin-8-jre-mac-x64.tar.gz')
  await downloadFile(TEMURIN_8_MAC_X64, archive, {
    onProgress: (received, total) => {
      const pct = total ? 5 + (received / total) * 70 : 20
      progress('java', pct, 'Downloading Java 8 (x64)…')
    },
  })

  progress('java', 80, 'Extracting Java 8…')
  const dest = getJavaDir()
  fs.rmSync(dest, { recursive: true, force: true })
  fs.mkdirSync(dest, { recursive: true })
  await extractTarball(archive, dest)

  const bin = resolveBundledJavaBin()
  if (!bin) throw new Error('Java 8 extracted but java binary not found')
  // Ensure executable
  try {
    fs.chmodSync(bin, 0o755)
  } catch {
    /* ignore */
  }
  progress('java', 100, 'Java 8 installed', bin)
  return bin
}

export async function probeJava(javaBin: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(javaBin, ['-version'], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr.on('data', (d: Buffer) => {
      err += d.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(err.trim().split('\n')[0] ?? 'java')
      else reject(new Error(`java -version failed (${code}): ${err}`))
    })
  })
}
