import {it} from 'node:test'
import assert from 'node:assert/strict'
import {meta,setup,viewFor} from '../src/logic.js'
it('supports two to six players and protects session keys',()=>{
 assert.equal(meta.minPlayers,2)
 assert.equal(meta.maxPlayers,6)
 assert.doesNotMatch(JSON.stringify(viewFor(setup(['secret','other-key']),'secret')),/secret|other-key/)
})
