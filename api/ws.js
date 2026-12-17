import {createArena} from '../live/src/arena.js'
// Vercel invokes this HTTP server for /api/ws?room=ABC123.
export default createArena({requireStore:true})
