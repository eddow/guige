// The portable base enables strict checks and keeps platform globals opt-in.
export const greeting = 'hello'

export function repeat(value: string): string {
	return value.repeat(2)
}

// @ts-expect-error Implicit any is rejected by the strict portable base.
export function implicitAny(value) {
	return value
}

// @ts-expect-error Node globals are unavailable until a package opts in.
export const nodeCwd = process.cwd()
