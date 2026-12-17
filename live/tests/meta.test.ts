import {expect,it} from 'vitest'
import {meta,setup,viewFor} from '../src/logic.js'
it('limits the room to two and protects session keys',()=>{
 expect(meta).toMatchObject({minPlayers:2,maxPlayers:2})
 expect(JSON.stringify(viewFor(setup(['secret']),'secret'))).not.toContain('secret')
})
