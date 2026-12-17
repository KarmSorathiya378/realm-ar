import {createArena} from '../live/src/arena.js'
// Vercel invokes this HTTP server for /api/ws?room=ABC123.
// Redis shares rooms across instances. A single warm instance can also host
// a short two-phone game on its own when no shared database is configured.
export default createArena()
