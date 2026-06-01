import { api, call } from './api'

/** Build the protocol URL the renderer uses to display a stored item image. */
export function imageUrl(filename: string | null | undefined): string | null {
  if (!filename) return null
  return `epos-img://img/${encodeURIComponent(filename)}`
}

const MAX_BYTES = 5 * 1024 * 1024

/**
 * Read a picked File in the browser, send its bytes over IPC, and resolve to
 * the stored filename. Validates type/size before transferring.
 */
export async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file')
  if (file.size > MAX_BYTES) throw new Error('Image exceeds the 5 MB limit')
  const buffer = await file.arrayBuffer()
  const base64 = arrayBufferToBase64(buffer)
  return call(api.items.saveImage(base64, file.type))
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}
