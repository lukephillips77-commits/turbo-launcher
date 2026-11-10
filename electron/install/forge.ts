import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { downloadFile, fetchJson } from './download'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'
import { getCacheDir } from '../paths'

/** Maven artifact version (legacy Forge used mc-forge-mc). */
export const FORGE_VERSION = '1.8.9-11.15.1.2318-1.8.9'
export const FORGE_LABEL = '1.8.9-11.15.1.2318'
export const FORGE_VERSION_ID = '1.8.9-forge1.8.9-11.15.1.2318'

const FORGE_INSTALLER_URL =
  `https://maven.minecraftforge.net/net/minecraftforge/forge/${FORGE_VERSION}/forge-${FORGE_VERSION}-installer.jar`

const FORGE_UNIVERSAL_URL =
  `https://maven.minecraftforge.net/net/minecraftforge/forge/${FORGE_VERSION}/forge-${FORGE_VERSION}-universal.jar`

interface InstallProfileLib {
  name: string
  url?: string
  serverreq?: boolean
  clientreq?: boolean
  checksums?: string[]
}

interface LegacyInstallProfile {
  install: {
    minecraft: string
    target: string
    path: string
    filePath: string
  }
  versionInfo: {
    id: string
    time: string
    releaseTime: string
    type: string
    minecraftArguments: string
    mainClass: string
    libraries: InstallProfileLib[]
  }
}

function mavenPath(name: string): string {
  const parts = name.split(':')
  const group = parts[0]
  const artifact = parts[1]
  const version = parts[2]
  const classifier = parts[3]
  const file = classifier
    ? `${artifact}-${version}-${classifier}.jar`
    : `${artifact}-${version}.jar`
  return path.join(...group.split('.'), artifact, version, file)
}

function defaultMavenUrl(name: string): string {
  const rel = mavenPath(name).split(path.sep).join('/')
  // Prefer Forge maven, fall back callers can override via url field
  if (name.startsWith('net.minecraftforge') || name.startsWith('net.minecraft:launchwrapper') || name.includes('forge')) {
    return `https://maven.minecraftforge.net/${rel}`
  }
  if (name.startsWith('com.mojang') || name.startsWith('net.minecraft')) {
    return `https://libraries.minecraft.net/${rel}`
  }
  return `https://libraries.minecraft.net/${rel}`
}

async function extractInstallerProfile(installerJar: string, destJson: string): Promise<LegacyInstallProfile> {
  // unzip -p installer install_profile.json
  await new Promise<void>((resolve, reject) => {
    const child = spawn('unzip', ['-p', installerJar, 'install_profile.json'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const chunks: Buffer[] = []
    let err = ''
    child.stdout.on('data', (d: Buffer) => chunks.push(d))
    child.stderr.on('data', (d: Buffer) => {
      err += d.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Failed to read install_profile.json: ${err || code}`))
        return
      }
      fs.writeFileSync(destJson, Buffer.concat(chunks))
      resolve()
    })
  })
  return JSON.parse(fs.readFileSync(destJson, 'utf8')) as LegacyInstallProfile
}

async function extractUniversalFromInstaller(installerJar: string, dest: string): Promise<void> {
  // Legacy installers embed forge-*-universal.jar
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      'bash',
      [
        '-lc',
        `unzip -l "$1" | awk '/forge-.*-universal\\.jar$/ {print $4; exit}'`,
        'extract',
        installerJar,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let name = ''
    let err = ''
    child.stdout.on('data', (d: Buffer) => {
      name += d.toString()
    })
    child.stderr.on('data', (d: Buffer) => {
      err += d.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0 || !name.trim()) {
        reject(new Error(`Could not locate universal jar in installer: ${err || code}`))
        return
      }
      const entry = name.trim()
      const extract = spawn('unzip', ['-p', installerJar, entry], {
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      const out = fs.createWriteStream(dest)
      extract.stdout.pipe(out)
      extract.stderr.on('data', (d: Buffer) => {
        err += d.toString()
      })
      extract.on('close', (c) => {
        if (c === 0) resolve()
        else reject(new Error(`extract universal failed: ${err || c}`))
      })
    })
  })
}

export async function ensureForge189(
  gameDir: string,
  javaBin: string,
  emit: ProgressEmitter,
): Promise<string> {
  const progress = makeProgress(emit)
  const versionId = FORGE_VERSION_ID
  const versionDir = path.join(gameDir, 'versions', versionId)
  const versionJsonPath = path.join(versionDir, `${versionId}.json`)
  fs.mkdirSync(versionDir, { recursive: true })

  if (fs.existsSync(versionJsonPath)) {
    // Sanity: forge universal present
    const forgeLib = path.join(
      gameDir,
      'libraries',
      'net',
      'minecraftforge',
      'forge',
      FORGE_VERSION,
      `forge-${FORGE_VERSION}-universal.jar`,
    )
    if (fs.existsSync(forgeLib)) {
      progress('forge', 100, 'Forge already installed', versionId)
      return versionId
    }
  }

  progress('forge', 5, 'Downloading Forge installer…')
  const cache = getCacheDir()
  const installer = path.join(cache, `forge-${FORGE_VERSION}-installer.jar`)
  await downloadFile(FORGE_INSTALLER_URL, installer, {
    onProgress: (r, t) => progress('forge', 5 + (t ? (r / t) * 20 : 5), 'Downloading Forge installer…'),
  })

  progress('forge', 30, 'Reading Forge install profile…')
  const profilePath = path.join(cache, `forge-${FORGE_VERSION}-install_profile.json`)
  const profile = await extractInstallerProfile(installer, profilePath)

  // Write version json from profile.versionInfo
  const versionInfo = {
    ...profile.versionInfo,
    id: versionId,
    inheritsFrom: '1.8.9',
    jar: '1.8.9',
  }
  fs.writeFileSync(versionJsonPath, JSON.stringify(versionInfo, null, 2))

  progress('forge', 40, 'Installing Forge libraries…')
  const libs = profile.versionInfo.libraries ?? []
  let i = 0
  for (const lib of libs) {
    // Skip server-only
    if (lib.clientreq === false && lib.serverreq === true) {
      i += 1
      continue
    }
    const rel = mavenPath(lib.name)
    const dest = path.join(gameDir, 'libraries', rel)
    if (!fs.existsSync(dest)) {
      const urls = [
        lib.url ? `${lib.url.replace(/\/?$/, '/')}${rel.split(path.sep).join('/')}` : null,
        defaultMavenUrl(lib.name),
        `https://maven.minecraftforge.net/${rel.split(path.sep).join('/')}`,
        `https://libraries.minecraft.net/${rel.split(path.sep).join('/')}`,
      ].filter(Boolean) as string[]

      let lastErr: unknown
      for (const url of urls) {
        try {
          await downloadFile(url, dest)
          lastErr = null
          break
        } catch (e) {
          lastErr = e
        }
      }
      if (lastErr) {
        // Some legacy libs are optional / already in vanilla; warn via progress
        progress('forge', 40 + (i / Math.max(libs.length, 1)) * 40, `Skip missing lib ${lib.name}`)
      }
    }
    i += 1
    if (i % 3 === 0 || i === libs.length) {
      progress('forge', 40 + (i / Math.max(libs.length, 1)) * 40, `Forge libs ${i}/${libs.length}`)
    }
  }

  progress('forge', 85, 'Installing Forge universal…')
  const forgeDest = path.join(
    gameDir,
    'libraries',
    'net',
    'minecraftforge',
    'forge',
    FORGE_VERSION,
    `forge-${FORGE_VERSION}-universal.jar`,
  )
  fs.mkdirSync(path.dirname(forgeDest), { recursive: true })
  try {
    await downloadFile(FORGE_UNIVERSAL_URL, forgeDest)
  } catch {
    await extractUniversalFromInstaller(installer, forgeDest)
  }

  // Copy vanilla jar into forge version folder as expected by some launchers
  const vanillaJar = path.join(gameDir, 'versions', '1.8.9', '1.8.9.jar')
  const forgeJarCopy = path.join(versionDir, `${versionId}.jar`)
  if (fs.existsSync(vanillaJar) && !fs.existsSync(forgeJarCopy)) {
    fs.copyFileSync(vanillaJar, forgeJarCopy)
  }

  // Touch java briefly so Rosetta/xattr warmup happens early
  await new Promise<void>((resolve) => {
    const child = spawn(javaBin, ['-version'], { stdio: 'ignore' })
    child.on('close', () => resolve())
    child.on('error', () => resolve())
  })

  progress('forge', 100, 'Forge installed', versionId)
  return versionId
}

/** Lightweight unit-testable maven path helper */
export function forgeMavenPath(name: string): string {
  return mavenPath(name)
}

export async function fetchForgeInstallerHead(): Promise<boolean> {
  try {
    await fetchJson<unknown>('https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml').catch(
      () => null,
    )
    return true
  } catch {
    return false
  }
}
