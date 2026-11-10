/**
 * Microsoft / Xbox / Minecraft auth scaffolding.
 *
 * BLOCKER: You must register your own Azure AD application and request
 * Mojang Minecraft Services API access. Do NOT copy another launcher's client ID.
 *
 * Setup:
 * 1. Azure Portal → App registrations → New registration (personal Microsoft accounts)
 * 2. Enable public client flows; add redirect for device code / localhost PKCE
 * 3. Apply for Minecraft API access via Microsoft / Mojang documentation
 * 4. Paste the Application (client) ID into Turbo Launcher Settings → Azure Client ID
 *
 * Flows scaffolded here:
 * - Device code (preferred for desktop)
 * - Authorization code + PKCE (browser redirect)
 *
 * Tokens are persisted via Electron safeStorage (macOS Keychain-backed).
 */

import { createHash, randomBytes } from 'node:crypto'
import { loadSettings } from '../settings'
import { clearTokens, loadTokens, saveTokens, type StoredMicrosoftTokens } from './tokenStore'
import type { Session } from './offline'

const XBOX_USER_AUTH = 'https://user.auth.xboxlive.com/user/authenticate'
const XBOX_XSTS = 'https://xsts.auth.xboxlive.com/xsts/authorize'
const MC_LOGIN = 'https://api.minecraftservices.com/authentication/login_with_xbox'
const MC_PROFILE = 'https://api.minecraftservices.com/minecraft/profile'

export interface DeviceCodeStart {
  deviceCode: string
  userCode: string
  verificationUri: string
  message: string
  expiresIn: number
  interval: number
}

export interface AuthStatus {
  configured: boolean
  clientId: string
  hasSession: boolean
  profileName?: string
  blocker: string | null
}

function requireClientId(): string {
  const id = loadSettings().azureClientId?.trim()
  if (!id) {
    throw new Error(
      'Azure Client ID not set. Register your own Azure app and paste the client ID in Settings. Do not use another launcher’s client ID.',
    )
  }
  return id
}

function base64Url(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = base64Url(randomBytes(32))
  const challenge = base64Url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

export function getAuthStatus(): AuthStatus {
  const settings = loadSettings()
  const clientId = settings.azureClientId?.trim() ?? ''
  const tokens = loadTokens()
  return {
    configured: Boolean(clientId),
    clientId,
    hasSession: Boolean(tokens?.minecraftToken && tokens?.profile),
    profileName: tokens?.profile?.name,
    blocker: clientId
      ? tokens?.minecraftToken
        ? null
        : 'Sign in with Microsoft once Mojang API access is approved for your Azure app.'
      : 'Set your own Azure Client ID in Settings. Mojang API approval is required for online play.',
  }
}

/** Start OAuth 2.0 device code flow against Microsoft identity platform. */
export async function startDeviceCodeFlow(): Promise<DeviceCodeStart> {
  const clientId = requireClientId()
  const tenant = loadSettings().azureTenant || 'consumers'
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/devicecode`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      scope: 'XboxLive.signin offline_access',
    }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Device code start failed (${res.status}): ${text}`)
  }
  const data = (await res.json()) as {
    device_code: string
    user_code: string
    verification_uri: string
    message: string
    expires_in: number
    interval: number
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri,
    message: data.message,
    expiresIn: data.expires_in,
    interval: data.interval,
  }
}

export async function pollDeviceCode(deviceCode: string): Promise<StoredMicrosoftTokens> {
  const clientId = requireClientId()
  const tenant = loadSettings().azureTenant || 'consumers'
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      client_id: clientId,
      device_code: deviceCode,
    }),
  })
  const data = (await res.json()) as Record<string, string>
  if (!res.ok) {
    const err = data.error || `http_${res.status}`
    if (err === 'authorization_pending' || err === 'slow_down') {
      const pending = new Error(err) as Error & { code: string }
      pending.code = err
      throw pending
    }
    throw new Error(data.error_description || err)
  }

  const msTokens: StoredMicrosoftTokens = {
    accessToken: data.access_token!,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  }

  const full = await exchangeMicrosoftForMinecraft(msTokens)
  saveTokens(full)
  return full
}

/** Build the browser authorize URL for PKCE (authorization code flow). */
export function buildPkceAuthorizeUrl(redirectUri: string, challenge: string, state: string): string {
  const clientId = requireClientId()
  const tenant = loadSettings().azureTenant || 'consumers'
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: 'XboxLive.signin offline_access',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  })
  return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params}`
}

export async function exchangePkceCode(
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<StoredMicrosoftTokens> {
  const clientId = requireClientId()
  const tenant = loadSettings().azureTenant || 'consumers'
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  })
  const data = (await res.json()) as Record<string, string>
  if (!res.ok) throw new Error(data.error_description || data.error || `token ${res.status}`)
  const msTokens: StoredMicrosoftTokens = {
    accessToken: data.access_token!,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  }
  const full = await exchangeMicrosoftForMinecraft(msTokens)
  saveTokens(full)
  return full
}

async function exchangeMicrosoftForMinecraft(ms: StoredMicrosoftTokens): Promise<StoredMicrosoftTokens> {
  // Xbox Live user token
  const xboxRes = await fetch(XBOX_USER_AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: {
        AuthMethod: 'RPS',
        SiteName: 'user.auth.xboxlive.com',
        RpsTicket: `d=${ms.accessToken}`,
      },
      RelyingParty: 'http://auth.xboxlive.com',
      TokenType: 'JWT',
    }),
  })
  if (!xboxRes.ok) {
    throw new Error(
      `Xbox auth failed (${xboxRes.status}). Ensure your Azure app has Xbox Live sign-in and Mojang API approval.`,
    )
  }
  const xbox = (await xboxRes.json()) as {
    Token: string
    DisplayClaims: { xui: Array<{ uhs: string }> }
  }

  const xstsRes = await fetch(XBOX_XSTS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: {
        SandboxId: 'RETAIL',
        UserTokens: [xbox.Token],
      },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT',
    }),
  })
  if (!xstsRes.ok) {
    throw new Error(`XSTS failed (${xstsRes.status}). Account may lack Xbox / Minecraft entitlement.`)
  }
  const xsts = (await xstsRes.json()) as {
    Token: string
    DisplayClaims: { xui: Array<{ uhs: string }> }
  }
  const uhs = xsts.DisplayClaims.xui[0]?.uhs
  if (!uhs) throw new Error('Missing Xbox user hash')

  const mcRes = await fetch(MC_LOGIN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken: `XBL3.0 x=${uhs};${xsts.Token}`,
    }),
  })
  if (!mcRes.ok) {
    const body = await mcRes.text()
    throw new Error(
      `Minecraft login failed (${mcRes.status}). Mojang API access may not be approved for this Azure client. ${body}`,
    )
  }
  const mc = (await mcRes.json()) as { access_token: string }

  const profileRes = await fetch(MC_PROFILE, {
    headers: { Authorization: `Bearer ${mc.access_token}` },
  })
  if (!profileRes.ok) {
    throw new Error(`Minecraft profile failed (${profileRes.status}). Does this account own Minecraft?`)
  }
  const profile = (await profileRes.json()) as { id: string; name: string }

  return {
    ...ms,
    xboxToken: xbox.Token,
    minecraftToken: mc.access_token,
    profile: { id: profile.id, name: profile.name },
  }
}

export function sessionFromStoredTokens(): Session | null {
  const tokens = loadTokens()
  if (!tokens?.minecraftToken || !tokens.profile) return null
  return {
    username: tokens.profile.name,
    uuid: tokens.profile.id.replace(
      /(.{8})(.{4})(.{4})(.{4})(.{12})/,
      '$1-$2-$3-$4-$5',
    ),
    accessToken: tokens.minecraftToken,
    type: 'microsoft',
    label: 'Microsoft account',
  }
}

export function logoutMicrosoft(): void {
  clearTokens()
}
