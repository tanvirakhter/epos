// Generate an Ed25519 key pair for signing licence tokens.
//   node keygen.js
// Put EPOS_LICENSE_PUBKEY into the app's licensing config (it verifies tokens),
// and LICENSE_PRIVATE_KEY into the server's environment (it signs them).
import { generateKeyPairSync } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const pub = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
const priv = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')

console.log('\n# App config (verifies tokens) — EPOS_LICENSE_PUBKEY:')
console.log(pub)
console.log('\n# Server env (signs tokens) — LICENSE_PRIVATE_KEY:')
console.log(priv)
console.log('')
