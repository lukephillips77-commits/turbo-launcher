import fs from 'node:fs'
import path from 'node:path'
import { downloadFile, fetchJson } from './download'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'

const VERSION_MANIFEST = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json'
const MC_VERSION = '1.8.9'

interface Manifest {
  versions: Array<{ id: string; url: string }>
}

interface Artifact {
  path: string
  sha1: string
  size: number
  url: string
}

interface Library {
  name: string
  downloads?: {
    artifact?: Artifact
    classifiers?: Record<string, Artifact>
  }
  natives?: Record<string, string>
  rules?: Array<{
    action: 'allow' | 'disallow'
    os?: { name?: string; version?: string }
  }>
}

export interface VersionJson {
  id: string
  mainClass: string
  minecraftArguments?: string
  assets: string
  assetIndex: { id: string; url: string; sha1: string }
  downloads: {
    client: Artifact
  }
  libraries: Library[]
}

function rulesAllow(lib: Library): boolean {
  if (!lib.rules || lib.rules.length === 0) return true
  let allowed = false
  for (const rule of lib.rules) {
    const osMatch = !rule.os?.name || rule.os.name === 'osx'
    if (!osMatch) continue
    allowed = rule.action === 'allow'
  }
  return allowed
}

function libraryPath(name: string): string {
  const [group, artifact, version, ...rest] = name.split(':')
  const classifier = rest[0]
  const file = classifier
    ? `${artifact}-${version}-${classifier}.jar`
    : `${artifact}-${version}.jar`
  return path.join(...group.split('.'), artifact, version, file)
}

export async function ensureMinecraft189(
  gameDir: string,
  emit: ProgressEmitter,
): Promise<VersionJson> {
  const progress = makeProgress(emit)
  progress('minecraft', 0, 'Resolving Minecraft 1.8.9…')

  const versionsDir = path.join(gameDir, 'versions', MC_VERSION)
  fs.mkdirSync(versionsDir, { recursive: true })
  const versionJsonPath = path.join(versionsDir, `${MC_VERSION}.json`)
  const clientJar = path.join(versionsDir, `${MC_VERSION}.jar`)

  let version: VersionJson
  if (fs.existsSync(versionJsonPath)) {
    version = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8')) as VersionJson
  } else {
    const manifest = await fetchJson<Manifest>(VERSION_MANIFEST)
    const entry = manifest.versions.find((v) => v.id === MC_VERSION)
    if (!entry) throw new Error('Minecraft 1.8.9 not found in version manifest')
    version = await fetchJson<VersionJson>(entry.url)
    fs.writeFileSync(versionJsonPath, JSON.stringify(version, null, 2))
  }

  progress('minecraft', 10, 'Downloading client jar…')
  await downloadFile(version.downloads.client.url, clientJar, {
    sha1: version.downloads.client.sha1,
    onProgress: (r, t) => progress('minecraft', 10 + (t ? (r / t) * 20 : 5), 'Downloading client jar…'),
  })

  const libs = version.libraries.filter(rulesAllow)
  let done = 0
  for (const lib of libs) {
    const artifact = lib.downloads?.artifact
    if (artifact) {
      const dest = path.join(gameDir, 'libraries', artifact.path || libraryPath(lib.name))
      await downloadFile(artifact.url, dest, { sha1: artifact.sha1 })
    }
    const nativeKey = lib.natives?.osx
    if (nativeKey && lib.downloads?.classifiers?.[nativeKey]) {
      const native = lib.downloads.classifiers[nativeKey]
      const dest = path.join(gameDir, 'libraries', native.path || libraryPath(`${lib.name}:${nativeKey}`))
      await downloadFile(native.url, dest, { sha1: native.sha1 })
    }
    done += 1
    progress('minecraft', 30 + (done / libs.length) * 40, `Libraries ${done}/${libs.length}`)
  }

  progress('minecraft', 75, 'Downloading assets…')
  const assetIndexPath = path.join(gameDir, 'assets', 'indexes', `${version.assetIndex.id}.json`)
  await downloadFile(version.assetIndex.url, assetIndexPath, { sha1: version.assetIndex.sha1 })
  const index = JSON.parse(fs.readFileSync(assetIndexPath, 'utf8')) as {
    objects: Record<string, { hash: string; size: number }>
  }
  const objects = Object.values(index.objects)
  let assetDone = 0
  // Download a reasonable batch — 1.8.9 assets are manageable; skip already present
  for (const obj of objects) {
    const hash = obj.hash
    const dest = path.join(gameDir, 'assets', 'objects', hash.slice(0, 2), hash)
    if (!fs.existsSync(dest)) {
      const url = `https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`
      await downloadFile(url, dest, { sha1: hash })
    }
    assetDone += 1
    if (assetDone % 50 === 0 || assetDone === objects.length) {
      progress(
        'minecraft',
        75 + (assetDone / objects.length) * 25,
        `Assets ${assetDone}/${objects.length}`,
      )
    }
  }

  progress('minecraft', 100, 'Minecraft 1.8.9 ready')
  return version
}

export { MC_VERSION, rulesAllow, libraryPath }
