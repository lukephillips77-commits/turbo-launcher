import fs from 'node:fs'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import { loadSettings } from '../settings'
import { ensureDirs, getGameDir, getLogsDir, isAppleSilicon } from '../paths'
import { resolveBundledJavaBin } from '../install/java'
import { readInstallMeta } from '../install/pipeline'
import { createOfflineSession, type Session } from '../auth/offline'
import { sessionFromStoredTokens } from '../auth/microsoft'
import { buildClasspath, loadMergedVersion, substituteArgs } from './classpath'
import { extractNatives } from './natives'
import type { ProgressEmitter } from '../progress'
import { makeProgress } from '../progress'
import { FORGE_VERSION_ID } from '../install/forge'

let running: ChildProcess | null = null

export function getRunningPid(): number | null {
  return running?.pid ?? null
}

export async function launchGame(emit: ProgressEmitter): Promise<{ pid: number; session: Session }> {
  const progress = makeProgress(emit)
  if (running && !running.killed) {
    throw new Error('Game is already running')
  }

  const settings = loadSettings()
  const gameDir = settings.gameDir || getGameDir()
  ensureDirs(gameDir)

  progress('launch', 5, 'Preparing session…')
  let session: Session
  if (settings.launchMode === 'microsoft') {
    const ms = sessionFromStoredTokens()
    if (!ms) {
      throw new Error(
        'Microsoft launch selected but no stored session. Use Offline / Dev mode, or complete Microsoft login after Azure + Mojang API approval.',
      )
    }
    session = ms
  } else {
    session = createOfflineSession(settings.offlineUsername)
  }

  progress('launch', 15, 'Resolving Java…')
  const meta = readInstallMeta()
  const javaBin =
    (meta?.javaBin && fs.existsSync(meta.javaBin) ? meta.javaBin : null) || resolveBundledJavaBin()
  if (!javaBin) throw new Error('Java 8 not installed — run install first')

  progress('launch', 25, 'Building classpath…')
  const { vanilla, forge } = loadMergedVersion(gameDir)
  const classpath = buildClasspath(gameDir, vanilla, forge)

  const nativesDir = path.join(gameDir, 'versions', FORGE_VERSION_ID, 'natives')
  progress('launch', 40, 'Extracting natives…')
  await extractNatives(gameDir, vanilla, nativesDir)

  const assetsDir = path.join(gameDir, 'assets')
  const argsTemplate =
    forge.minecraftArguments ||
    vanilla.minecraftArguments ||
    '--username ${auth_player_name} --version ${version_name} --gameDir ${game_directory} --assetsDir ${assets_root} --assetIndex ${assets_index_name} --uuid ${auth_uuid} --accessToken ${auth_access_token} --userProperties ${user_properties} --userType ${user_type}'

  const gameArgs = substituteArgs(argsTemplate, {
    auth_player_name: session.username,
    version_name: FORGE_VERSION_ID,
    game_directory: gameDir,
    assets_root: assetsDir,
    assets_index_name: vanilla.assetIndex?.id || vanilla.assets || '1.8',
    auth_uuid: session.uuid.replace(/-/g, ''),
    auth_access_token: session.accessToken,
    user_properties: '{}',
    user_type: session.type === 'microsoft' ? 'msa' : 'legacy',
    version_type: session.type === 'offline' ? 'turbo-offline' : 'release',
    auth_session: session.accessToken,
  })

  // Fixed window size from launcher settings (1.8.9 accepts --width/--height)
  gameArgs.push(
    '--width',
    String(settings.resolutionWidth || 1280),
    '--height',
    String(settings.resolutionHeight || 720),
  )

  const ramMb = settings.ramMb || 2048
  const extraJava = (settings.javaArgs || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('-Djava.library.path'))

  const jvmArgs = [
    `-Xmx${ramMb}M`,
    `-Xms${Math.min(512, ramMb)}M`,
    // Required for LWJGL 2 / Minecraft on macOS (Cocoa must own the first thread)
    '-XstartOnFirstThread',
    `-Djava.library.path=${nativesDir}`,
    `-Dorg.lwjgl.librarypath=${nativesDir}`,
    '-Dorg.lwjgl.opengl.Display.allowSoftwareOpenGL=true',
    '-Dfml.ignoreInvalidMinecraftCertificates=true',
    '-Dfml.ignorePatchDiscrepancies=true',
    ...extraJava,
    '-cp',
    classpath,
    forge.mainClass || 'net.minecraft.launchwrapper.Launch',
    ...gameArgs,
  ]

  // Ensure tweakClass present for Forge if not in template
  if (!jvmArgs.includes('--tweakClass')) {
    jvmArgs.push('--tweakClass', 'net.minecraftforge.fml.common.launcher.FMLTweaker')
  }

  progress(
    'launch',
    70,
    session.type === 'offline' ? 'Launching (Offline / Dev)…' : 'Launching…',
    session.label,
  )

  const logDir = getLogsDir()
  fs.mkdirSync(logDir, { recursive: true })
  const logPath = path.join(logDir, `game-${Date.now()}.log`)
  const logStream = fs.createWriteStream(logPath, { flags: 'a' })
  logStream.write(`# Turbo Launcher\n# mode=${session.type} user=${session.username}\n# java=${javaBin}\n\n`)

  const env = { ...process.env }
  // Help LWJGL / legacy Java on Apple Silicon via Rosetta-translated x64 JRE
  if (isAppleSilicon()) {
    env.JAVA_TOOL_OPTIONS = env.JAVA_TOOL_OPTIONS || ''
  }

  running = spawn(javaBin, jvmArgs, {
    cwd: gameDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  running.stdout?.on('data', (d: Buffer) => logStream.write(d))
  running.stderr?.on('data', (d: Buffer) => logStream.write(d))
  running.on('close', (code) => {
    logStream.write(`\n# exited ${code}\n`)
    logStream.end()
    running = null
  })
  running.on('error', (err) => {
    logStream.write(`\n# spawn error ${err.message}\n`)
    logStream.end()
    running = null
  })

  if (!running.pid) throw new Error('Failed to spawn Minecraft process')

  progress('launch', 100, 'Game started', `pid ${running.pid} · ${session.label}`)
  return { pid: running.pid, session }
}

export function stopGame(): boolean {
  if (!running) return false
  running.kill('SIGTERM')
  running = null
  return true
}
