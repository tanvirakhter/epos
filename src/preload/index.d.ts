import type { EposApi } from '@shared/types'

declare global {
  interface Window {
    api: EposApi
  }
}

export {}
