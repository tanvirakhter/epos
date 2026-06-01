import { createConnection } from 'node:net'
import { writeFile } from 'node:fs/promises'
import type { AppSettings } from '@shared/types'

/**
 * Sends a raw ESC/POS buffer to the configured destination:
 *  - 'network': a TCP socket to host:port (port 9100 is the common raw-print
 *    port for networked thermal printers).
 *  - 'file': writes the raw bytes to a file (useful for testing / spooling).
 *  - 'none': no-op, so the app is fully usable without a printer attached.
 *
 * All paths reject with a descriptive error that the IPC layer surfaces to the
 * UI rather than crashing the process.
 */
export async function sendToPrinter(buffer: Buffer, settings: AppSettings): Promise<void> {
  switch (settings.printerType) {
    case 'none':
      return

    case 'file': {
      if (!settings.printerTarget) throw new Error('No printer file path configured')
      await writeFile(settings.printerTarget, buffer)
      return
    }

    case 'network': {
      const [host, portStr] = settings.printerTarget.split(':')
      if (!host) throw new Error('Network printer address is not configured (expected "host:port")')
      const port = Number(portStr ?? '9100')
      if (!Number.isInteger(port) || port <= 0) throw new Error('Invalid printer port')
      await sendOverTcp(buffer, host, port)
      return
    }

    default:
      throw new Error(`Unknown printer type: ${String(settings.printerType)}`)
  }
}

function sendOverTcp(buffer: Buffer, host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port })
    const timer = setTimeout(() => {
      socket.destroy()
      reject(new Error(`Timed out connecting to printer at ${host}:${port}`))
    }, 5000)

    socket.on('connect', () => {
      socket.write(buffer, (err) => {
        if (err) {
          clearTimeout(timer)
          socket.destroy()
          reject(err)
          return
        }
        socket.end()
      })
    })
    socket.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    socket.on('close', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}
