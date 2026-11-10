import fs from 'node:fs'
import { ensureDirs, getGameDir, getInstallMetaPath, resolveTurboClientJar } from '../paths'
import { loadSettings } from '../settings'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'
import { ensureJava8, probeJava } from './java'
import { ensureMinecraft189 } from './minecraft'
import { ensureForge189, FORGE_VERSION, FORGE_VERSION_ID } from './forge'
import { ensureTurboMod } from './mod'

export interface InstallResult {
  javaBin: string
  javaVersion: string
  gameDir: string
  forgeVersionId: string
  modPath: string
}

export interface InstallMeta {
  complete: boolean
  forgeVersionId: string
  forgeVersion: string
  javaBin?: string
  modPath?: string
  updatedAt: string
}

export function readInstallMeta(): InstallMeta | null {
  const p = getInstallMetaPath()
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8')) as InstallMeta
  } catch {
    return null
  }
}

function writeInstallMeta(meta: InstallMeta): void {
  fs.writeFileSync(getInstallMetaPath(), JSON.stringify(meta, null, 2), 'utf8')
}

export function isInstallComplete(gameDir?: string): boolean {
  const settings = loadSettings()
  const dir = gameDir || settings.gameDir || getGameDir()
  const meta = readInstallMeta()
  if (!meta?.complete) return false
  const forgeJson = `${dir}/versions/${FORGE_VERSION_ID}/${FORGE_VERSION_ID}.json`
  const mods = `${dir}/mods`
  const hasMod =
    fs.existsSync(mods) &&
    fs.readdirSync(mods).some((f) => /^TurboClient-.*\.jar$/i.test(f))
  return fs.existsSync(forgeJson) && hasMod && Boolean(meta.javaBin && fs.existsSync(meta.javaBin))
}

export async function runInstallPipeline(emit: ProgressEmitter): Promise<InstallResult> {
  const progress = makeProgress(emit)
  const settings = loadSettings()
  const gameDir = settings.gameDir || getGameDir()
  ensureDirs(gameDir)

  progress('java', 0, 'Starting install…')
  const javaBin = await ensureJava8(emit)
  const javaVersion = await probeJava(javaBin)

  await ensureMinecraft189(gameDir, emit)
  await ensureForge189(gameDir, javaBin, emit)
  const modPath = ensureTurboMod(gameDir, emit)

  const result: InstallResult = {
    javaBin,
    javaVersion,
    gameDir,
    forgeVersionId: FORGE_VERSION_ID,
    modPath,
  }

  writeInstallMeta({
    complete: true,
    forgeVersionId: FORGE_VERSION_ID,
    forgeVersion: FORGE_VERSION,
    javaBin,
    modPath,
    updatedAt: new Date().toISOString(),
  })

  progress('done', 100, 'Install complete')
  return result
}

export function getInstallStatus() {
  const settings = loadSettings()
  const gameDir = settings.gameDir || getGameDir()
  return {
    complete: isInstallComplete(gameDir),
    gameDir,
    turboJar: resolveTurboClientJar(),
    meta: readInstallMeta(),
  }
}
