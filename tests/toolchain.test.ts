import base from '@guiboros/tsconfig/base.json'
import { describe, expect, it } from 'vitest'

describe('shared TypeScript base', () => {
	it('exports strict, ESM-only, portable compiler settings', () => {
		expect(base.compilerOptions.strict).toBe(true)
		expect(base.compilerOptions.module).toBe('ESNext')
		expect(base.compilerOptions.moduleResolution).toBe('Bundler')
		expect(base.compilerOptions.types).toEqual([])
		expect(base.compilerOptions.lib).toEqual(['ES2023'])
		expect(base.compilerOptions.noEmit).toBe(true)
	})
})
