import fs from 'node:fs'
import path from 'node:path'
import type { VersionJson } from '../install/minecraft'
import { rulesAllow } from '../install/minecraft'
import { FORGE_VERSION, FORGE_VERSION_ID } from '../install/forge'

export interface LaunchVersion {
  id: string
  mainClass: string
  minecraftArguments: string
  libraries: Array<{ name: string; path?: string }>
  inheritsFrom?: string
  jar?: string
}

export function loadMergedVersion(gameDir: string): { vanilla: VersionJson; forge: LaunchVersion } {
  const vanillaPath = path.join(gameDir, 'versions', '1.8.9', '1.8.9.json')
  const forgePath = path.join(gameDir, 'versions', FORGE_VERSION_ID, `${FORGE_VERSION_ID}.json`)
  if (!fs.existsSync(vanillaPath)) throw new Error('Missing Minecraft 1.8.9 version json')
  if (!fs.existsSync(forgePath)) throw new Error('Missing Forge version json — run install first')
  const vanilla = JSON.parse(fs.readFileSync(vanillaPath, 'utf8')) as VersionJson
  const forge = JSON.parse(fs.readFileSync(forgePath, 'utf8')) as LaunchVersion
  return { vanilla, forge }
}

function mavenRel(name: string): string {
  const parts = name.split(':')
  const group = parts[0]!
  const artifact = parts[1]!
  const version = parts[2]!
  const classifier = parts[3]
  const file = classifier
    ? `${artifact}-${version}-${classifier}.jar`
    : `${artifact}-${version}.jar`
  return path.join(...group.split('.'), artifact, version, file)
}

export function buildClasspath(gameDir: string, vanilla: VersionJson, forge: LaunchVersion): string {
  const jars = new Set<string>()

  for (const lib of vanilla.libraries) {
    if (!rulesAllow(lib)) continue
    const artifact = lib.downloads?.artifact
    if (!artifact) continue
    const p = path.join(gameDir, 'libraries', artifact.path)
    if (fs.existsSync(p)) jars.add(p)
  }

  for (const lib of forge.libraries ?? []) {
    const rel = lib.path || mavenRel(lib.name)
    const p = path.join(gameDir, 'libraries', rel)
    if (fs.existsSync(p)) jars.add(p)
  }

  // Ensure forge universal is present
  const forgeJar = path.join(
    gameDir,
    'libraries',
    'net',
    'minecraftforge',
    'forge',
    FORGE_VERSION,
    `forge-${FORGE_VERSION}-universal.jar`,
  )
  if (fs.existsSync(forgeJar)) jars.add(forgeJar)

  const clientJar = path.join(gameDir, 'versions', '1.8.9', '1.8.9.jar')
  if (!fs.existsSync(clientJar)) throw new Error('Missing 1.8.9 client jar')
  jars.add(clientJar)

  return [...jars].join(path.delimiter)
}

/**
 * Tokenize Forge/vanilla 1.8.9 argument templates without breaking paths that
 * contain spaces (e.g. ~/Library/Application Support/...).
 */
export function substituteArgs(
  template: string,
  vars: Record<string, string>,
): string[] {
  const placeholder = (key: string) => `\${${key}}`
  const tokens = template.trim().split(/\s+/).filter(Boolean)
  const out: string[] = []
  for (const token of tokens) {
    let matched = false
    for (const [key, value] of Object.entries(vars)) {
      const ph = placeholder(key)
      if (token === ph) {
        out.push(value)
        matched = true
        break
      }
      if (token.includes(ph)) {
        out.push(token.split(ph).join(value))
        matched = true
        break
      }
    }
    if (!matched) out.push(token)
  }
  return out
}
