import fs from 'node:fs'
import path from 'node:path'
import https from 'node:https'
import http from 'node:http'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { createWriteStream } from 'node:fs'

export async function downloadFile(
  url: string,
  dest: string,
  options?: {
    sha1?: string
    onProgress?: (received: number, total: number | null) => void
    redirects?: number
  },
): Promise<void> {
  const redirects = options?.redirects ?? 0
  if (redirects > 8) throw new Error(`Too many redirects for ${url}`)

  fs.mkdirSync(path.dirname(dest), { recursive: true })

  if (options?.sha1 && fs.existsSync(dest)) {
    const existing = createHash('sha1').update(fs.readFileSync(dest)).digest('hex')
    if (existing === options.sha1) return
  }

  const tmp = `${dest}.part`
  await new Promise<void>((resolve, reject) => {
    const getter = url.startsWith('https:') ? https.get : http.get
    const req = getter(url, { headers: { 'User-Agent': 'TurboLauncher/0.1' } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        downloadFile(res.headers.location, dest, { ...options, redirects: redirects + 1 })
          .then(resolve)
          .catch(reject)
        return
      }
      if (!res.statusCode || res.statusCode >= 400) {
        reject(new Error(`Download failed ${res.statusCode ?? '??'} for ${url}`))
        res.resume()
        return
      }
      const total = res.headers['content-length'] ? Number(res.headers['content-length']) : null
      let received = 0
      const hash = options?.sha1 ? createHash('sha1') : null
      const out = createWriteStream(tmp)
      res.on('data', (chunk: Buffer) => {
        received += chunk.length
        hash?.update(chunk)
        options?.onProgress?.(received, total)
      })
      pipeline(res, out)
        .then(() => {
          if (options?.sha1) {
            const digest = hash!.digest('hex')
            if (digest !== options.sha1) {
              fs.rmSync(tmp, { force: true })
              reject(new Error(`SHA1 mismatch for ${url}: expected ${options.sha1}, got ${digest}`))
              return
            }
          }
          fs.renameSync(tmp, dest)
          resolve()
        })
        .catch(reject)
    })
    req.on('error', reject)
  })
}

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'TurboLauncher/0.1' },
  })
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`)
  return (await res.json()) as T
}

export function fileSha1(file: string): string {
  return createHash('sha1').update(fs.readFileSync(file)).digest('hex')
}
