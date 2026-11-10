import type { TurboApi } from './preload'

declare global {
  interface Window {
    turbo: TurboApi
  }
}

export {}
