import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { ProgressEvent } from './progress'
import type { LauncherSettings } from './settings'

const api = {
  getSettings: (): Promise<LauncherSettings> => ipcRenderer.invoke('get-settings'),
  saveSettings: (partial: Partial<LauncherSettings>): Promise<LauncherSettings> =>
    ipcRenderer.invoke('save-settings', partial),
  getInstallStatus: () => ipcRenderer.invoke('get-install-status'),
  getAuthStatus: () => ipcRenderer.invoke('get-auth-status'),
  getNews: () => ipcRenderer.invoke('get-news'),
  getChangelog: () => ipcRenderer.invoke('get-changelog'),
  getPaths: () => ipcRenderer.invoke('get-paths'),
  getAccounts: () => ipcRenderer.invoke('get-accounts'),
  switchAccount: (accountId: string) => ipcRenderer.invoke('switch-account', accountId),
  removeAccount: (accountId: string) => ipcRenderer.invoke('remove-account', accountId),
  getLastLog: () => ipcRenderer.invoke('get-last-log'),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  getVersions: () => ipcRenderer.invoke('get-versions'),
  install: () => ipcRenderer.invoke('install'),
  play: () => ipcRenderer.invoke('play'),
  stopGame: () => ipcRenderer.invoke('stop-game'),
  getRunningPid: () => ipcRenderer.invoke('get-running-pid'),
  msStartDeviceCode: () => ipcRenderer.invoke('ms-start-device-code'),
  msPollDeviceCode: (deviceCode: string) => ipcRenderer.invoke('ms-poll-device-code', deviceCode),
  msStartPkce: () => ipcRenderer.invoke('ms-start-pkce'),
  msLogout: () => ipcRenderer.invoke('ms-logout'),
  openPath: (target: string) => ipcRenderer.invoke('open-path', target),
  openModsFolder: () => ipcRenderer.invoke('open-mods-folder'),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowClose: () => ipcRenderer.invoke('window-close'),
  onProgress: (cb: (event: ProgressEvent) => void): (() => void) => {
    const listener = (_e: IpcRendererEvent, payload: ProgressEvent) => cb(payload)
    ipcRenderer.on('progress', listener)
    return () => {
      ipcRenderer.removeListener('progress', listener)
    }
  },
}

contextBridge.exposeInMainWorld('turbo', api)

export type TurboApi = typeof api
