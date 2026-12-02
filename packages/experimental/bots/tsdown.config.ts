import { defineConfig } from 'tsdown'
import { clientBundle } from '../../client/tsdown.client.ts'

/** Host entry plus the browser half the panel ships as. */
export default defineConfig(clientBundle(import.meta.dirname, ['lib/types/index.js'], { hostPhase: true }))
