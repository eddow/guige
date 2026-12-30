// Portable in-memory conversation runtime. Keeps all conversation state in
// memory and exposes the shared core RuntimeTransport contract without
// platform-global dependencies.

import type {
	AgentEvent,
	AgentEventListener,
	EventSource,
	EventSubscription,
	FailureReply,
	JsonValue,
	MessageAcceptedPayload,
	ReplyDeltaPayload,
	ReplyEndedPayload,
	ReplyFor,
	ResumeResult,
	RuntimeRequest,
	RuntimeStatus,
	RuntimeStatusPayload,
	RuntimeTransport,
	StopResult,
	SuccessReply,
	TurnStartedPayload,
	WorkspaceId,
} from '@guige/core'

export type ProviderMessageRole = 'user' | 'assistant'

export type ProviderMessage = {
	readonly role: ProviderMessageRole
	readonly text: string
}

export type ProviderInput = {
	readonly workspaceId: WorkspaceId
	readonly requestId: string
	readonly messageId: string
	readonly input: string
	/** Completed turns only, oldest first. */
	readonly history: readonly ProviderMessage[]
	/** Prior completed turns followed by the current user input. */
	readonly messages: readonly ProviderMessage[]
}

export interface CancellationSignal {
	readonly aborted: boolean
	readonly reason: string | undefined
	addEventListener(type: 'abort', listener: () => void): void
	removeEventListener(type: 'abort', listener: () => void): void
}

export type ProviderContext = {
	readonly workspaceId: WorkspaceId
	readonly requestId: string
	readonly messageId: string
	readonly signal: CancellationSignal
}

export interface ConversationProvider {
	stream(
		input: ProviderInput,
		context: ProviderContext
	): AsyncIterable<string> | Promise<AsyncIterable<string>>
}

export type ProviderFunction = (
	input: ProviderInput,
	context: ProviderContext
) => AsyncIterable<string> | Promise<AsyncIterable<string>>

export type Provider = ConversationProvider | ProviderFunction

export interface RuntimeOptions {
	readonly provider?: Provider
	readonly clock?: () => string
}

class CancellationController {
	private didAbort = false
	private abortReason: string | undefined
	private readonly listeners = new Set<() => void>()
	readonly signal: CancellationSignal

	constructor() {
		const controller = this
		this.signal = {
			get aborted() {
				return controller.didAbort
			},
			get reason() {
				return controller.abortReason
			},
			addEventListener(type, listener) {
				if (type !== 'abort') return
				if (controller.didAbort) {
					listener()
					return
				}
				controller.listeners.add(listener)
			},
			removeEventListener(type, listener) {
				if (type === 'abort') controller.listeners.delete(listener)
			},
		}
	}

	abort(reason = 'cancelled'): void {
		if (this.didAbort) return
		this.didAbort = true
		this.abortReason = reason
		const listeners = [...this.listeners]
		this.listeners.clear()
		for (const listener of listeners) {
			try {
				listener()
			} catch {
				// Cancellation listeners must not break the runtime.
			}
		}
	}
}

interface TextStreamItem {
	readonly kind: 'text'
	readonly text: string
}

interface ErrorStreamItem {
	readonly kind: 'error'
	readonly error: Error
}

type StreamItem = TextStreamItem | ErrorStreamItem

interface StreamWaiter {
	resolve(result: IteratorResult<string>): void
	reject(error: unknown): void
}

/** A manually driven async stream used to test deterministic turns and races. */
export class ControllableStream implements AsyncIterable<string> {
	private readonly items: StreamItem[] = []
	private readonly waiters: StreamWaiter[] = []
	private closed = false;

	[Symbol.asyncIterator](): AsyncIterator<string> {
		return this
	}

	next(): Promise<IteratorResult<string>> {
		if (this.items.length > 0) {
			const item = this.items.shift()!
			if (item.kind === 'error') return Promise.reject(item.error)
			return Promise.resolve({ value: item.text, done: false })
		}
		if (this.closed) return Promise.resolve({ value: undefined, done: true })
		return new Promise<IteratorResult<string>>((resolve, reject) => {
			this.waiters.push({ resolve, reject })
		})
	}

	push(text: string): void {
		if (this.closed) return
		const waiter = this.waiters.shift()
		if (waiter) {
			waiter.resolve({ value: text, done: false })
			return
		}
		this.items.push({ kind: 'text', text })
	}

	fail(error: Error | string): void {
		if (this.closed) return
		const failure = typeof error === 'string' ? new Error(error) : error
		const waiter = this.waiters.shift()
		this.closed = true
		if (waiter) {
			waiter.reject(failure)
			return
		}
		this.items.push({ kind: 'error', error: failure })
		for (const pending of this.waiters.splice(0)) pending.reject(failure)
	}

	end(): void {
		if (this.closed) return
		this.closed = true
		for (const waiter of this.waiters.splice(0)) {
			waiter.resolve({ value: undefined, done: true })
		}
	}

	close(): void {
		this.end()
	}
}

export function createControllableStream(): ControllableStream {
	return new ControllableStream()
}

export interface ProviderCall {
	readonly input: ProviderInput
	readonly context: ProviderContext
	readonly stream: ControllableStream
}

export interface MockProviderOptions {
	/** Optional pre-created streams consumed in call order. */
	readonly streams?: readonly ControllableStream[]
	/** End each new stream immediately, producing an empty completed turn. */
	readonly autoEnd?: boolean
}

/** Deterministic provider exposing one controllable stream per invocation. */
export class MockProvider implements ConversationProvider {
	readonly calls: ProviderCall[] = []
	private readonly pendingStreams: ControllableStream[] = []
	private readonly streamWaiters: Array<{
		index: number
		resolve: (stream: ControllableStream) => void
	}> = []
	private readonly autoEnd: boolean

	constructor(options: MockProviderOptions = {}) {
		this.pendingStreams.push(...(options.streams ?? []))
		this.autoEnd = options.autoEnd ?? false
	}

	get streams(): readonly ControllableStream[] {
		return this.calls.map((call) => call.stream)
	}

	enqueue(stream: ControllableStream): void {
		this.pendingStreams.push(stream)
	}

	stream(input: ProviderInput, context: ProviderContext): AsyncIterable<string> {
		const session = this.pendingStreams.shift() ?? new ControllableStream()
		const index = this.calls.length
		this.calls.push({ input, context, stream: session })
		if (this.autoEnd) session.end()
		for (const waiter of [...this.streamWaiters]) {
			if (waiter.index !== index) continue
			this.streamWaiters.splice(this.streamWaiters.indexOf(waiter), 1)
			waiter.resolve(session)
		}
		return session
	}

	waitForStream(index = 0): Promise<ControllableStream> {
		const existing = this.calls[index]
		if (existing) return Promise.resolve(existing.stream)
		return new Promise<ControllableStream>((resolve) => {
			this.streamWaiters.push({ index, resolve })
		})
	}
}

export function createMockProvider(options: MockProviderOptions = {}): MockProvider {
	return new MockProvider(options)
}

interface PendingTurn {
	readonly requestId: string
	readonly text: string
	readonly userMessageId: string
}

interface ActiveTurn {
	readonly messageId: string
	readonly requestId: string
	readonly controller: CancellationController
	readonly pending: PendingTurn
	active: boolean
	terminal: boolean
}

interface WorkspaceState {
	readonly workspaceId: WorkspaceId
	status: RuntimeStatus
	paused: boolean
	queue: PendingTurn[]
	active: ActiveTurn | undefined
	sequence: number
	messageCounter: number
	readonly listeners: Set<AgentEventListener>
	readonly deliveries: Array<{ event: AgentEvent; listeners: AgentEventListener[] }>
	consumerDeferred: boolean
	readonly history: ProviderMessage[]
	consumer: Promise<void> | undefined
}

function createDefaultProvider(): Provider {
	return {
		async *stream(input: ProviderInput): AsyncIterable<string> {
			yield `Echo: ${input.input}`
		},
	}
}

export class InMemoryRuntime implements RuntimeTransport {
	private readonly provider: Provider
	private readonly clock: () => string
	private readonly states = new Map<WorkspaceId, WorkspaceState>()
	private disposed = false

	constructor(options: RuntimeOptions = {}) {
		this.provider = options.provider ?? createDefaultProvider()
		this.clock = options.clock ?? (() => new Date().toISOString())
	}

	async request<R extends RuntimeRequest>(request: R): Promise<ReplyFor<R>> {
		if (this.disposed) {
			return this.fail(
				request.workspaceId,
				request.requestId,
				'disposed',
				'Runtime has been disposed'
			) as ReplyFor<R>
		}

		switch (request.type) {
			case 'submit': {
				if (typeof request.message !== 'string' || request.message.trim().length === 0) {
					return this.fail(
						request.workspaceId,
						request.requestId,
						'invalid_message',
						'Message must be a nonblank string'
					) as ReplyFor<R>
				}
				const state = this.getState(request.workspaceId)
				const queued =
					state.active !== undefined ||
					state.queue.length > 0 ||
					state.paused ||
					state.status === 'failed' ||
					state.status === 'waiting'
				const userMessageId = this.nextMessageId(state, 'message')
				const payload: MessageAcceptedPayload = {
					messageId: userMessageId,
					text: request.message,
					queued,
				}
				state.queue.push({
					requestId: request.requestId,
					text: request.message,
					userMessageId,
				})
				this.emit(state, 'human', 'message.accepted', payload, request.requestId)
				this.ensureConsumer(state)
				return this.success(request.workspaceId, request.requestId, {
					accepted: true,
				}) as ReplyFor<R>
			}
			case 'stop': {
				const state = this.getState(request.workspaceId)
				return this.success(
					request.workspaceId,
					request.requestId,
					this.stop(state, request.requestId)
				) as ReplyFor<R>
			}
			case 'resume': {
				const state = this.getState(request.workspaceId)
				return this.success(
					request.workspaceId,
					request.requestId,
					this.resume(state, request.requestId)
				) as ReplyFor<R>
			}
			case 'inspect': {
				const state = this.states.get(request.workspaceId)
				return this.success(request.workspaceId, request.requestId, {
					status: state?.status ?? 'idle',
				}) as ReplyFor<R>
			}
			default: {
				const fallback = request as RuntimeRequest
				return this.fail(
					fallback.workspaceId,
					fallback.requestId,
					'invalid_request',
					'Unsupported runtime request'
				) as ReplyFor<R>
			}
		}
	}

	subscribe(workspaceId: WorkspaceId, listener: AgentEventListener): EventSubscription {
		const state = this.getState(workspaceId)
		// A new subscription must not inherit a pending delivery for the same callback.
		const subscription: AgentEventListener = (event) => listener(event)
		if (!this.disposed) state.listeners.add(subscription)
		return Object.assign(
			() => {
				state.listeners.delete(subscription)
			},
			{ workspaceId }
		)
	}

	/** Cancel active work, drop queued input and release all listeners. */
	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (const state of this.states.values()) {
			const active = state.active
			if (active) {
				active.active = false
				active.terminal = true
				state.active = undefined
				active.controller.abort('disposed')
			}
			state.queue.length = 0
			state.listeners.clear()
			state.paused = true
		}
	}

	private getState(workspaceId: WorkspaceId): WorkspaceState {
		let state = this.states.get(workspaceId)
		if (!state) {
			state = {
				workspaceId,
				status: 'idle',
				paused: false,
				queue: [],
				active: undefined,
				sequence: 0,
				messageCounter: 0,
				listeners: new Set(),
				deliveries: [],
				consumerDeferred: false,
				history: [],
				consumer: undefined,
			}
			this.states.set(workspaceId, state)
		}
		return state
	}

	private nextMessageId(state: WorkspaceState, role: 'message' | 'reply'): string {
		state.messageCounter += 1
		return `${state.workspaceId}:${role}:${state.messageCounter}`
	}

	private emit<P extends JsonValue>(
		state: WorkspaceState,
		source: EventSource,
		name: string,
		payload: P,
		correlationId?: string
	): void {
		state.sequence += 1
		const event: AgentEvent<P> = {
			id: `${state.workspaceId}:event:${state.sequence}`,
			sequence: state.sequence,
			timestamp: this.clock(),
			source,
			name,
			payload,
			...(correlationId === undefined ? {} : { correlationId }),
		}
		// Keep the current delivery in the queue so nested emits only append.
		state.deliveries.push({ event, listeners: [...state.listeners] })
		if (state.deliveries.length > 1) return
		for (const delivery of state.deliveries) {
			for (const listener of delivery.listeners) {
				if (!state.listeners.has(listener)) continue
				try {
					listener(delivery.event)
				} catch {
					// A faulty listener must not interrupt conversation processing.
				}
			}
		}
		state.deliveries.length = 0
		if (state.consumerDeferred) {
			state.consumerDeferred = false
			this.ensureConsumer(state)
		}
	}

	private setStatus(state: WorkspaceState, status: RuntimeStatus, correlationId?: string): void {
		if (state.status === status) return
		state.status = status
		const payload: RuntimeStatusPayload = { status }
		this.emit(state, 'system', 'runtime.status', payload, correlationId)
	}

	private success(workspaceId: string, requestId: string, result: JsonValue): SuccessReply {
		return {
			ok: true,
			workspaceId,
			requestId,
			result,
		}
	}

	private fail(
		workspaceId: string,
		requestId: string,
		code: string,
		message: string
	): FailureReply {
		return {
			ok: false,
			workspaceId,
			requestId,
			failure: { code, message },
		}
	}

	private stop(state: WorkspaceState, requestId: string): StopResult {
		const active = state.active
		let stopped = false
		if (active) {
			this.interrupt(state, active)
			stopped = true
		}
		if (
			active ||
			state.queue.length > 0 ||
			state.status === 'running' ||
			state.status === 'failed' ||
			state.status === 'waiting' ||
			state.paused
		) {
			state.paused = true
			this.setStatus(state, 'paused', requestId)
			stopped = true
		}
		return { stopped }
	}

	private interrupt(state: WorkspaceState, active: ActiveTurn): void {
		if (active.terminal) return
		active.active = false
		active.terminal = true
		if (state.active === active) state.active = undefined
		active.controller.abort('stopped')
		const payload: ReplyEndedPayload = {
			messageId: active.messageId,
			outcome: 'interrupted',
		}
		this.emit(state, 'system', 'reply.ended', payload, active.requestId)
	}

	private resume(state: WorkspaceState, requestId: string): ResumeResult {
		if (!(state.paused || state.status === 'paused' || state.status === 'failed')) {
			return { resumed: false }
		}
		state.paused = false
		if (state.queue.length === 0) {
			this.setStatus(state, state.consumer === undefined ? 'idle' : 'waiting', requestId)
		} else if (state.consumer !== undefined) {
			this.setStatus(state, 'waiting', requestId)
		} else {
			this.setStatus(state, 'waiting', requestId)
			this.ensureConsumer(state)
		}
		return { resumed: true }
	}

	private ensureConsumer(state: WorkspaceState): void {
		if (this.disposed || state.consumer) return
		if (state.paused || state.status === 'failed' || state.queue.length === 0) return
		// Deliver queued acknowledgements before starting a turn so listeners can stop it.
		if (state.deliveries.length > 0) {
			state.consumerDeferred = true
			return
		}
		// Reserve the consumer slot before runConsumer synchronously starts a
		// turn and emits events, so reentrant submissions cannot start a second consumer.
		state.consumer = Promise.resolve()
		const consumer = this.runConsumer(state)
			.catch(() => {
				if (!this.disposed) this.setStatus(state, 'failed')
			})
			.finally(() => {
				if (state.consumer === consumer) state.consumer = undefined
				if (
					!this.disposed &&
					!state.paused &&
					state.status !== 'failed' &&
					state.queue.length > 0 &&
					!state.consumer
				) {
					this.ensureConsumer(state)
				}
			})
		state.consumer = consumer
	}

	private async runConsumer(state: WorkspaceState): Promise<void> {
		while (!this.disposed && !state.paused && state.status !== 'failed' && state.queue.length > 0) {
			const pending = state.queue.shift()!
			await this.runTurn(state, pending)
		}
		if (this.disposed) return
		if (!state.paused && state.status !== 'failed' && state.queue.length === 0) {
			this.setStatus(state, 'idle')
		}
	}

	private async runTurn(state: WorkspaceState, pending: PendingTurn): Promise<void> {
		const messageId = this.nextMessageId(state, 'reply')
		const controller = new CancellationController()
		const token: ActiveTurn = {
			messageId,
			requestId: pending.requestId,
			controller,
			pending,
			active: true,
			terminal: false,
		}
		state.active = token
		this.setStatus(state, 'running', pending.requestId)
		if (!token.active || token.terminal) return
		const started: TurnStartedPayload = { messageId }
		this.emit(state, 'system', 'turn.started', started, pending.requestId)
		if (!token.active || token.terminal) return

		const history = state.history.map((entry) => ({ ...entry }))
		const input: ProviderInput = {
			workspaceId: state.workspaceId,
			requestId: pending.requestId,
			messageId,
			input: pending.text,
			history,
			messages: [...history, { role: 'user', text: pending.text }],
		}
		const context: ProviderContext = {
			workspaceId: state.workspaceId,
			requestId: pending.requestId,
			messageId,
			signal: controller.signal,
		}

		let replyText = ''
		try {
			const stream = await this.openStream(input, context)
			if (!token.active || token.terminal) {
				await this.closeStream(stream)
				return
			}
			for await (const chunk of stream) {
				if (!token.active || token.terminal) continue
				if (typeof chunk !== 'string') {
					throw new TypeError('Provider stream yielded a non-string chunk')
				}
				replyText += chunk
				const delta: ReplyDeltaPayload = { messageId, text: chunk }
				this.emit(state, 'system', 'reply.delta', delta, pending.requestId)
			}
			if (token.active && !token.terminal) {
				token.active = false
				token.terminal = true
				if (state.active === token) state.active = undefined
				state.history.push(
					{ role: 'user', text: pending.text },
					{ role: 'assistant', text: replyText }
				)
				const ended: ReplyEndedPayload = { messageId, outcome: 'completed' }
				this.emit(state, 'system', 'reply.ended', ended, pending.requestId)
			}
		} catch (error) {
			if (token.active && !token.terminal) {
				token.active = false
				token.terminal = true
				if (state.active === token) state.active = undefined
				const message = error instanceof Error ? error.message : String(error)
				const ended: ReplyEndedPayload = {
					messageId,
					outcome: 'failed',
					error: message,
				}
				this.emit(state, 'system', 'reply.ended', ended, pending.requestId)
				this.setStatus(state, 'failed', pending.requestId)
			}
		} finally {
			if (state.active === token) state.active = undefined
		}
	}

	private async openStream(
		input: ProviderInput,
		context: ProviderContext
	): Promise<AsyncIterable<string>> {
		if (typeof this.provider === 'function') {
			return await this.provider(input, context)
		}
		return await this.provider.stream(input, context)
	}

	private async closeStream(stream: AsyncIterable<string>): Promise<void> {
		const iterator = stream[Symbol.asyncIterator]()
		if (!iterator.return) return
		try {
			await iterator.return()
		} catch {
			// Closing an unused provider stream is best effort.
		}
	}
}

export function createRuntime(options: RuntimeOptions = {}): InMemoryRuntime {
	return new InMemoryRuntime(options)
}

export function createInMemoryRuntime(options: RuntimeOptions = {}): InMemoryRuntime {
	return new InMemoryRuntime(options)
}

export function createInMemoryTransport(options: RuntimeOptions = {}): InMemoryRuntime {
	return new InMemoryRuntime(options)
}

export type { InMemoryRuntime as Runtime }
export { InMemoryRuntime as InMemoryTransport }
