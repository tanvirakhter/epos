import type { ApiResult } from '@shared/types'

/**
 * Unwrap an ApiResult: return the data on success, throw the error message on
 * failure so callers can use plain try/catch. `window.api` is the contextBridge
 * surface exposed by the preload script.
 */
export async function call<T>(promise: Promise<ApiResult<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) throw new Error(result.error)
  return result.data
}

export const api = window.api
