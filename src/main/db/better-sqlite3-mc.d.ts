// better-sqlite3-multiple-ciphers is API-compatible with better-sqlite3, so we
// reuse @types/better-sqlite3 for its typings.
declare module 'better-sqlite3-multiple-ciphers' {
  import Database = require('better-sqlite3')
  export = Database
}
