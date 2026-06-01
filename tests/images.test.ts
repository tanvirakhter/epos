import { describe, it, expect } from 'vitest'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createImagesService } from '../src/main/services/images'

const dir = join(tmpdir(), 'epos-img-test')
const images = createImagesService(dir)

describe('images.resolvePath — path traversal protection', () => {
  it('resolves a plain filename inside the images dir', () => {
    expect(images.resolvePath('abc.png')).toBe(join(dir, 'abc.png'))
  })

  it('rejects parent-directory traversal', () => {
    expect(images.resolvePath('../secret.txt')).toBeNull()
    expect(images.resolvePath('../../etc/passwd')).toBeNull()
  })

  it('rejects nested path components', () => {
    expect(images.resolvePath('sub/dir/file.png')).toBeNull()
  })

  it('rejects empty input', () => {
    expect(images.resolvePath('')).toBeNull()
  })
})

describe('images.save — type validation', () => {
  it('rejects unsupported MIME types', async () => {
    await expect(images.save('AAAA', 'application/pdf')).rejects.toThrow(/Unsupported/)
  })

  it('rejects empty data', async () => {
    await expect(images.save('', 'image/png')).rejects.toThrow(/empty/)
  })
})
