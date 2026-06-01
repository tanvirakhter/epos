import { existsSync, mkdirSync } from 'node:fs'
import { writeFile, unlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Item image storage. Images are written as files under a per-user directory
 * and referenced from the database by filename only. The renderer never touches
 * the filesystem — it sends image bytes over IPC, and reads images back through
 * the `epos-img://` protocol (see main/index.ts).
 */
const MAX_BYTES = 5 * 1024 * 1024 // 5 MB
const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

export function createImagesService(imagesDir: string) {
  if (!existsSync(imagesDir)) mkdirSync(imagesDir, { recursive: true })

  /** Resolve a stored filename to an absolute path, guarding against traversal. */
  function resolvePath(filename: string): string | null {
    // Only ever trust the basename — never any directory component.
    const safe = basename(filename)
    if (!safe || safe !== filename) return null
    const full = join(imagesDir, safe)
    if (!full.startsWith(imagesDir)) return null
    return full
  }

  async function save(dataBase64: string, mime: string): Promise<string> {
    const ext = MIME_EXT[mime]
    if (!ext) throw new Error('Unsupported image type (use PNG, JPEG, WebP, or GIF)')
    const buffer = Buffer.from(dataBase64, 'base64')
    if (buffer.byteLength === 0) throw new Error('Image is empty')
    if (buffer.byteLength > MAX_BYTES) throw new Error('Image exceeds the 5 MB limit')

    const filename = `${randomUUID()}.${ext}`
    await writeFile(join(imagesDir, filename), buffer)
    return filename
  }

  async function remove(filename: string | null | undefined): Promise<void> {
    if (!filename) return
    const full = resolvePath(filename)
    if (!full || !existsSync(full)) return
    try {
      await unlink(full)
    } catch {
      // A missing/locked image file must never block the operation that triggered it.
    }
  }

  return { save, remove, resolvePath, dir: imagesDir }
}

export type ImagesService = ReturnType<typeof createImagesService>
