import type { AgentEvent, ReplyFor, StopRequest, SubmitRequest } from '@guige/core'
import {
	isMessageAcceptedEvent,
	isReplyDeltaEvent,
	isReplyEndedEvent,
	isRuntimeStatusEvent,
	isTurnStartedEvent,
} from '@guige/core'
import { createMockProvider, createRuntime } from '@guige/runtime'
import { describe, expect, it, vi } from 'vitest'

async function waitFor(predicate: () => boolean): Promise<void> {
	await vi.waitFor(() => {
		if (!predicate()) throw new Error('condition was not met')
	})
}

function statusOf(event: AgentEvent): string | undefined {
	if (!isRuntimeStatusEvent(event)) return undefined
	return event.payload.status
}

function makeRuntime() {
	const provider = createMockProvider()
	const timestamp = '2026-12-30T05:00:00.000Z'
	const runtime = createRuntime({ provider, clock: () => timestamp })
	return { provider, runtime, timestamp }
}

describe('in-memory runtime transport', () => {
	it('correlates inspect and rejects invalid submit replies without scheduling work', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'

		const inspect = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(inspect).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-inspect',
			result: { status: 'idle' },
		})

		const blank = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-blank',
			message: '   \n\t ',
		})
		expect(blank.ok).toBe(false)
		if (blank.ok) throw new Error('Expected blank submit failure')
		expect(blank.workspaceId).toBe(workspaceId)
		expect(blank.requestId).toBe('req-blank')
		expect(blank.failure.code).toBe('invalid_message')

		const nonString = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-object',
			message: { text: 'hello' },
		})
		expect(nonString.ok).toBe(false)
		if (nonString.ok) throw new Error('Expected non-string submit failure')
		expect(nonString.workspaceId).toBe(workspaceId)
		expect(nonString.requestId).toBe('req-object')
		expect(provider.calls).toHaveLength(0)
		const after = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect-2',
		})
		expect(after).toMatchObject({ ok: true, result: { status: 'idle' } })
	})

	it('streams a deterministic turn lifecycle with ordered correlated events', async () => {
		const { provider, runtime, timestamp } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		const subscription = runtime.subscribe(workspaceId, (event) => events.push(event))

		const reply = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'hello',
		})
		expect(reply).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-1',
			result: { accepted: true },
		})
		const stream = await provider.waitForStream(0)
		const running = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(running).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-inspect',
			result: { status: 'running' },
		})

		stream.push('Hel')
		stream.push('lo')
		stream.end()
		await waitFor(() =>
			events.some((event) => event.name === 'runtime.status' && statusOf(event) === 'idle')
		)

		expect(events.map((event) => event.name)).toEqual([
			'message.accepted',
			'runtime.status',
			'turn.started',
			'reply.delta',
			'reply.delta',
			'reply.ended',
			'runtime.status',
		])
		expect(events.map((event) => event.sequence)).toEqual([1, 2, 3, 4, 5, 6, 7])
		expect(new Set(events.map((event) => event.id)).size).toBe(events.length)
		expect(events.every((event) => event.timestamp === timestamp)).toBe(true)

		const accepted = events[0]
		if (!accepted || !isMessageAcceptedEvent(accepted)) throw new Error('Expected acceptance')
		expect(accepted.source).toBe('human')
		expect(accepted.correlationId).toBe('req-1')
		expect(accepted.payload).toMatchObject({ text: 'hello', queued: false })
		const userMessageId = accepted.payload.messageId

		const started = events[2]
		if (!started || !isTurnStartedEvent(started)) throw new Error('Expected turn start')
		expect(started.source).toBe('system')
		expect(started.correlationId).toBe('req-1')
		const assistantMessageId = started.payload.messageId
		expect(assistantMessageId).not.toBe(userMessageId)

		const deltas = events.filter(isReplyDeltaEvent)
		expect(deltas.map((event) => event.payload.text)).toEqual(['Hel', 'lo'])
		expect(deltas.every((event) => event.payload.messageId === assistantMessageId)).toBe(true)
		expect(deltas.every((event) => event.correlationId === 'req-1')).toBe(true)

		const ended = events[5]
		if (!ended || !isReplyEndedEvent(ended)) throw new Error('Expected reply end')
		expect(ended.payload).toEqual({ messageId: assistantMessageId, outcome: 'completed' })
		expect(ended.correlationId).toBe('req-1')
		expect(events.filter(isReplyEndedEvent)).toHaveLength(1)
		const statuses = events.filter(isRuntimeStatusEvent).map((event) => event.payload.status)
		expect(statuses).toEqual(['running', 'idle'])

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-2',
			message: 'again',
		})
		const secondStream = await provider.waitForStream(1)
		secondStream.push('Ok')
		secondStream.end()
		await waitFor(() => events.filter((event) => statusOf(event) === 'idle').length === 2)

		expect(provider.calls[0]?.input.history).toEqual([])
		expect(provider.calls[0]?.input.messages).toEqual([{ role: 'user', text: 'hello' }])
		expect(provider.calls[1]?.input.history).toEqual([
			{ role: 'user', text: 'hello' },
			{ role: 'assistant', text: 'Hello' },
		])
		expect(provider.calls[1]?.input.messages).toEqual([
			{ role: 'user', text: 'hello' },
			{ role: 'assistant', text: 'Hello' },
			{ role: 'user', text: 'again' },
		])
		subscription()
	})

	it('acknowledges busy submissions and runs them sequentially in FIFO order', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => events.push(event))

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-first',
			message: 'first',
		})
		const firstStream = await provider.waitForStream(0)
		const second = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-second',
			message: 'second',
		})
		const third = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-third',
			message: 'third',
		})
		expect(second).toMatchObject({ ok: true, result: { accepted: true } })
		expect(third).toMatchObject({ ok: true, result: { accepted: true } })

		const accepted = events.filter(isMessageAcceptedEvent)
		expect(accepted.map((event) => event.payload.text)).toEqual(['first', 'second', 'third'])
		expect(accepted.map((event) => event.payload.queued)).toEqual([false, true, true])
		expect(accepted.map((event) => event.correlationId)).toEqual([
			'req-first',
			'req-second',
			'req-third',
		])
		expect(provider.calls).toHaveLength(1)

		firstStream.push('one')
		firstStream.end()
		const secondStream = await provider.waitForStream(1)
		expect(provider.calls).toHaveLength(2)
		expect(provider.calls[1]?.input.input).toBe('second')
		secondStream.push('two')
		secondStream.end()
		const thirdStream = await provider.waitForStream(2)
		expect(provider.calls).toHaveLength(3)
		expect(provider.calls[2]?.input.input).toBe('third')
		thirdStream.push('three')
		thirdStream.end()
		await waitFor(() => events.some((event) => statusOf(event) === 'idle'))

		expect(provider.calls.map((call) => call.input.input)).toEqual(['first', 'second', 'third'])
		const ended = events.filter(isReplyEndedEvent)
		expect(ended.map((event) => event.payload.outcome)).toEqual([
			'completed',
			'completed',
			'completed',
		])
		const deltas = events.filter(isReplyDeltaEvent)
		expect(deltas.map((event) => event.payload.text)).toEqual(['one', 'two', 'three'])
		expect(new Set(ended.map((event) => event.payload.messageId)).size).toBe(3)
		const started = events.filter(isTurnStartedEvent).map((event) => event.payload.messageId)
		expect(started).toEqual(ended.map((event) => event.payload.messageId))
	})

	it('delivers acceptance before a reentrant stop to both subscribers', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const first: AgentEvent[] = []
		const second: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => {
			first.push(event)
			if (isMessageAcceptedEvent(event)) {
				void runtime.request({ type: 'stop', workspaceId, requestId: 'stop' })
			}
		})
		runtime.subscribe(workspaceId, (event) => second.push(event))

		await runtime.request({ type: 'submit', workspaceId, requestId: 'one', message: 'first' })
		expect(second.map((event) => event.sequence)).toEqual([1, 2])
		expect(second.map((event) => statusOf(event) ?? event.name)).toEqual([
			'message.accepted',
			'paused',
		])
		expect(first).toEqual(second)
		expect(provider.calls).toHaveLength(0)
	})

	it('delivers reentrant submissions in order before starting inference', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const first: AgentEvent[] = []
		const second: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => {
			first.push(event)
			if (isMessageAcceptedEvent(event) && event.correlationId === 'one') {
				void runtime.request({ type: 'submit', workspaceId, requestId: 'two', message: 'second' })
			}
		})
		runtime.subscribe(workspaceId, (event) => {
			second.push(event)
			if (isTurnStartedEvent(event)) {
				void runtime.request({ type: 'stop', workspaceId, requestId: 'stop' })
			}
		})

		await runtime.request({ type: 'submit', workspaceId, requestId: 'one', message: 'first' })
		expect(second.map((event) => event.sequence)).toEqual([1, 2, 3, 4, 5, 6])
		expect(second.filter(isMessageAcceptedEvent).map((event) => event.correlationId)).toEqual([
			'one',
			'two',
		])
		expect(first).toEqual(second)
		expect(provider.calls).toHaveLength(0)
	})

	it('skips a subscriber removed during dispatch for both current and queued events', async () => {
		const { runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const received: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => {
			if (!isMessageAcceptedEvent(event)) return
			void runtime.request({ type: 'stop', workspaceId, requestId: 'stop' })
			unsubscribe()
		})
		const unsubscribe = runtime.subscribe(workspaceId, (event) => received.push(event))

		await runtime.request({ type: 'submit', workspaceId, requestId: 'one', message: 'first' })
		expect(received).toEqual([])
	})

	it('isolates workspace subscriptions and stops delivery after unsubscribe', async () => {
		const { provider, runtime } = makeRuntime()
		const firstWorkspaceEvents: AgentEvent[] = []
		const otherWorkspaceEvents: AgentEvent[] = []
		const cancelledEvents: AgentEvent[] = []
		const firstSubscription = runtime.subscribe('workspace-1', (event) =>
			firstWorkspaceEvents.push(event)
		)
		const otherSubscription = runtime.subscribe('workspace-2', (event) =>
			otherWorkspaceEvents.push(event)
		)
		const cancelledSubscription = runtime.subscribe('workspace-1', (event) =>
			cancelledEvents.push(event)
		)
		expect(firstSubscription.workspaceId).toBe('workspace-1')
		expect(otherSubscription.workspaceId).toBe('workspace-2')
		cancelledSubscription()

		await runtime.request({
			type: 'submit',
			workspaceId: 'workspace-1',
			requestId: 'req-1',
			message: 'hello',
		})
		const firstStream = await provider.waitForStream(0)
		firstStream.push('hi')
		firstStream.end()
		await waitFor(() => firstWorkspaceEvents.some((event) => statusOf(event) === 'idle'))
		expect(otherWorkspaceEvents).toEqual([])
		expect(cancelledEvents).toEqual([])
		expect(firstWorkspaceEvents.length).toBeGreaterThan(0)

		const beforeUnsubscribe = firstWorkspaceEvents.length
		firstSubscription()
		await runtime.request({
			type: 'submit',
			workspaceId: 'workspace-1',
			requestId: 'req-2',
			message: 'again',
		})
		const secondStream = await provider.waitForStream(1)
		secondStream.push('ok')
		secondStream.end()
		await waitFor(() => provider.calls.length === 2)
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(firstWorkspaceEvents).toHaveLength(beforeUnsubscribe)
	})
})

describe('interruption, failure and disposal', () => {
	it('stops immediately, discards late chunks and drains after resume cleanup', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => events.push(event))

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'turn1',
		})
		const firstStream = await provider.waitForStream(0)
		firstStream.push('par')
		await waitFor(() => events.some(isReplyDeltaEvent))
		const firstStarted = events.find(isTurnStartedEvent)
		if (!firstStarted) throw new Error('Expected first turn start')
		const firstMessageId = firstStarted.payload.messageId

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-2',
			message: 'turn2',
		})
		const queuedAccepted = events.filter(isMessageAcceptedEvent).at(-1)
		expect(queuedAccepted?.payload).toMatchObject({ text: 'turn2', queued: true })

		const stopped = await runtime.request({
			type: 'stop',
			workspaceId,
			requestId: 'req-stop',
		})
		expect(stopped).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-stop',
			result: { stopped: true },
		})
		const interrupted = events.filter(isReplyEndedEvent)
		expect(interrupted).toHaveLength(1)
		expect(interrupted[0]?.payload).toEqual({
			messageId: firstMessageId,
			outcome: 'interrupted',
		})
		expect(interrupted[0]?.correlationId).toBe('req-1')

		const inspectPaused = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect-paused',
		})
		expect(inspectPaused).toMatchObject({ ok: true, result: { status: 'paused' } })

		const resume = await runtime.request({
			type: 'resume',
			workspaceId,
			requestId: 'req-resume',
		})
		expect(resume).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-resume',
			result: { resumed: true },
		})
		const inspectWaiting = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect-waiting',
		})
		expect(inspectWaiting).toMatchObject({ ok: true, result: { status: 'waiting' } })
		expect(provider.calls).toHaveLength(1)

		firstStream.push(' late text')
		firstStream.end()
		const secondStream = await provider.waitForStream(1)
		expect(provider.calls).toHaveLength(2)
		expect(provider.calls[1]?.input.input).toBe('turn2')
		expect(provider.calls[1]?.input.history).toEqual([])
		expect(provider.calls[1]?.input.messages).toEqual([{ role: 'user', text: 'turn2' }])
		secondStream.push('answer')
		secondStream.end()
		await waitFor(() => events.some((event) => statusOf(event) === 'idle'))

		expect(events.filter(isReplyDeltaEvent).map((event) => event.payload.text)).toEqual([
			'par',
			'answer',
		])
		const ended = events.filter(isReplyEndedEvent)
		expect(ended.map((event) => event.payload.outcome)).toEqual(['interrupted', 'completed'])
		const byMessageId = new Map<string, number>()
		for (const event of ended) {
			byMessageId.set(event.payload.messageId, (byMessageId.get(event.payload.messageId) ?? 0) + 1)
		}
		expect([...byMessageId.values()]).toEqual([1, 1])
		expect(byMessageId.get(firstMessageId)).toBe(1)
		expect(provider.calls).toHaveLength(2)
	})

	it('handles stop requested synchronously from the running status event', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		let stopPromise: Promise<ReplyFor<StopRequest>> | undefined
		runtime.subscribe(workspaceId, (event) => {
			events.push(event)
			if (isRuntimeStatusEvent(event) && event.payload.status === 'running') {
				stopPromise = runtime.request({
					type: 'stop',
					workspaceId,
					requestId: 'req-stop',
				})
			}
		})

		const reply = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'hello',
		})
		expect(reply).toMatchObject({ ok: true, result: { accepted: true } })
		if (!stopPromise) throw new Error('Expected reentrant stop request')
		const stopped = await stopPromise
		expect(stopped).toMatchObject({ ok: true, result: { stopped: true } })
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(provider.calls).toHaveLength(0)
		expect(events.map((event) => event.name)).toEqual([
			'message.accepted',
			'runtime.status',
			'reply.ended',
			'runtime.status',
		])
		expect(events.filter(isRuntimeStatusEvent).map((event) => event.payload.status)).toEqual([
			'running',
			'paused',
		])
		expect(events.filter(isTurnStartedEvent)).toHaveLength(0)
		const ended = events.filter(isReplyEndedEvent)
		expect(ended).toHaveLength(1)
		expect(ended[0]?.payload.outcome).toBe('interrupted')
		const inspect = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(inspect).toMatchObject({ ok: true, result: { status: 'paused' } })
	})

	it('handles stop requested synchronously from the turn.started event', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		let stopPromise: Promise<ReplyFor<StopRequest>> | undefined
		runtime.subscribe(workspaceId, (event) => {
			events.push(event)
			if (isTurnStartedEvent(event)) {
				stopPromise = runtime.request({
					type: 'stop',
					workspaceId,
					requestId: 'req-stop',
				})
			}
		})

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'hello',
		})
		if (!stopPromise) throw new Error('Expected reentrant stop request')
		const stopped = await stopPromise
		expect(stopped).toMatchObject({ ok: true, result: { stopped: true } })
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(provider.calls).toHaveLength(0)
		expect(events.map((event) => event.name)).toEqual([
			'message.accepted',
			'runtime.status',
			'turn.started',
			'reply.ended',
			'runtime.status',
		])
		expect(events.filter(isRuntimeStatusEvent).map((event) => event.payload.status)).toEqual([
			'running',
			'paused',
		])
		const ended = events.filter(isReplyEndedEvent)
		expect(ended).toHaveLength(1)
		expect(ended[0]?.payload.outcome).toBe('interrupted')
	})

	it('handles stop requested synchronously from the message.accepted event', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		let stopPromise: Promise<ReplyFor<StopRequest>> | undefined
		runtime.subscribe(workspaceId, (event) => {
			events.push(event)
			if (isMessageAcceptedEvent(event)) {
				stopPromise = runtime.request({
					type: 'stop',
					workspaceId,
					requestId: 'req-stop',
				})
			}
		})

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'hello',
		})
		if (!stopPromise) throw new Error('Expected reentrant stop request')
		const stopped = await stopPromise
		expect(stopped).toMatchObject({ ok: true, result: { stopped: true } })
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(provider.calls).toHaveLength(0)
		expect(events.map((event) => event.name)).toEqual(['message.accepted', 'runtime.status'])
		expect(events.filter(isRuntimeStatusEvent).map((event) => event.payload.status)).toEqual([
			'paused',
		])
		const inspect = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(inspect).toMatchObject({ ok: true, result: { status: 'paused' } })
	})

	it('keeps FIFO ordering and single inference when submit reenters running status', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		let reentrantPromise: Promise<ReplyFor<SubmitRequest>> | undefined
		runtime.subscribe(workspaceId, (event) => {
			events.push(event)
			if (isRuntimeStatusEvent(event) && event.payload.status === 'running' && !reentrantPromise) {
				reentrantPromise = runtime.request({
					type: 'submit',
					workspaceId,
					requestId: 'req-2',
					message: 'second',
				})
			}
		})

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'first',
		})
		if (!reentrantPromise) throw new Error('Expected reentrant submit')
		expect(await reentrantPromise).toMatchObject({ ok: true, result: { accepted: true } })

		expect(provider.calls).toHaveLength(1)
		expect(provider.calls[0]?.input.input).toBe('first')
		expect(events.filter(isTurnStartedEvent)).toHaveLength(1)
		expect(events.filter(isMessageAcceptedEvent).map((event) => event.payload.queued)).toEqual([
			false,
			true,
		])

		const firstStream = await provider.waitForStream(0)
		firstStream.push('one')
		firstStream.end()
		const secondStream = await provider.waitForStream(1)
		expect(provider.calls).toHaveLength(2)
		expect(provider.calls[1]?.input.input).toBe('second')
		secondStream.push('two')
		secondStream.end()
		await waitFor(() => events.some((event) => statusOf(event) === 'idle'))

		expect(provider.calls.map((call) => call.input.input)).toEqual(['first', 'second'])
		expect(events.filter(isReplyDeltaEvent).map((event) => event.payload.text)).toEqual([
			'one',
			'two',
		])
		const ended = events.filter(isReplyEndedEvent)
		expect(ended.map((event) => event.payload.outcome)).toEqual(['completed', 'completed'])
		const started = events.filter(isTurnStartedEvent).map((event) => event.payload.messageId)
		expect(started).toEqual(ended.map((event) => event.payload.messageId))
	})

	it('handles submit reentering turn.started without orphaning turns on stop', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		let reentrantPromise: Promise<ReplyFor<SubmitRequest>> | undefined
		runtime.subscribe(workspaceId, (event) => {
			events.push(event)
			if (isTurnStartedEvent(event) && !reentrantPromise) {
				reentrantPromise = runtime.request({
					type: 'submit',
					workspaceId,
					requestId: 'req-2',
					message: 'second',
				})
			}
		})

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'first',
		})
		if (!reentrantPromise) throw new Error('Expected reentrant submit')
		expect(await reentrantPromise).toMatchObject({ ok: true, result: { accepted: true } })
		expect(provider.calls).toHaveLength(1)
		expect(provider.calls[0]?.input.input).toBe('first')
		expect(events.filter(isTurnStartedEvent)).toHaveLength(1)

		const stopped = await runtime.request({
			type: 'stop',
			workspaceId,
			requestId: 'req-stop',
		})
		expect(stopped).toMatchObject({ ok: true, result: { stopped: true } })
		expect(provider.calls).toHaveLength(1)
		const firstStream = await provider.waitForStream(0)
		firstStream.push('late')
		firstStream.end()
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(provider.calls).toHaveLength(1)
		expect(events.filter(isReplyEndedEvent).map((event) => event.payload.outcome)).toEqual([
			'interrupted',
		])

		const resumed = await runtime.request({
			type: 'resume',
			workspaceId,
			requestId: 'req-resume',
		})
		expect(resumed).toMatchObject({ ok: true, result: { resumed: true } })
		const secondStream = await provider.waitForStream(1)
		expect(provider.calls).toHaveLength(2)
		expect(provider.calls[1]?.input.input).toBe('second')
		secondStream.push('answer')
		secondStream.end()
		await waitFor(() => events.some((event) => statusOf(event) === 'idle'))

		expect(events.filter(isReplyDeltaEvent).map((event) => event.payload.text)).toEqual(['answer'])
		const ended = events.filter(isReplyEndedEvent)
		expect(ended.map((event) => event.payload.outcome)).toEqual(['interrupted', 'completed'])
		expect(provider.calls.map((call) => call.input.input)).toEqual(['first', 'second'])
		expect(events.filter(isTurnStartedEvent)).toHaveLength(2)
	})

	it('reports provider failure, keeps pending work queued and resumes after failure', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => events.push(event))

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'failing',
		})
		const firstStream = await provider.waitForStream(0)
		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-2',
			message: 'pending',
		})
		firstStream.fail(new Error('provider exploded'))
		await waitFor(() => events.some((event) => statusOf(event) === 'failed'))

		const failed = events.find(isReplyEndedEvent)
		if (!failed) throw new Error('Expected failed reply end')
		expect(failed.payload.outcome).toBe('failed')
		expect(failed.payload.error).toBe('provider exploded')
		expect(failed.correlationId).toBe('req-1')
		expect(provider.calls).toHaveLength(1)
		const inspect = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(inspect).toMatchObject({ ok: true, result: { status: 'failed' } })

		const resumed = await runtime.request({
			type: 'resume',
			workspaceId,
			requestId: 'req-resume',
		})
		expect(resumed).toMatchObject({ ok: true, result: { resumed: true } })
		const secondStream = await provider.waitForStream(1)
		expect(provider.calls[1]?.input.input).toBe('pending')
		expect(provider.calls[1]?.input.history).toEqual([])
		expect(provider.calls[1]?.input.messages).toEqual([{ role: 'user', text: 'pending' }])
		secondStream.push('recovered')
		secondStream.end()
		await waitFor(() => events.some((event) => statusOf(event) === 'idle'))

		const ended = events.filter(isReplyEndedEvent)
		expect(ended.map((event) => event.payload.outcome)).toEqual(['failed', 'completed'])
		expect(provider.calls).toHaveLength(2)
	})

	it('disposes active and queued work without further events', async () => {
		const { provider, runtime } = makeRuntime()
		const workspaceId = 'workspace-1'
		const events: AgentEvent[] = []
		runtime.subscribe(workspaceId, (event) => events.push(event))

		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-1',
			message: 'first',
		})
		const firstStream = await provider.waitForStream(0)
		await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-2',
			message: 'second',
		})
		firstStream.push('partial')
		await waitFor(() => events.some(isReplyDeltaEvent))
		const eventCount = events.length

		runtime.dispose()
		firstStream.push(' late')
		firstStream.end()
		await new Promise((resolve) => setTimeout(resolve, 10))
		expect(events).toHaveLength(eventCount)
		expect(provider.calls).toHaveLength(1)

		const inspect = await runtime.request({
			type: 'inspect',
			workspaceId,
			requestId: 'req-inspect',
		})
		expect(inspect.ok).toBe(false)
		if (inspect.ok) throw new Error('Expected disposed failure')
		expect(inspect.workspaceId).toBe(workspaceId)
		expect(inspect.requestId).toBe('req-inspect')
		expect(inspect.failure.code).toBe('disposed')

		const submit = await runtime.request({
			type: 'submit',
			workspaceId,
			requestId: 'req-3',
			message: 'after',
		})
		expect(submit.ok).toBe(false)
		if (submit.ok) throw new Error('Expected disposed failure')
		expect(submit.failure.code).toBe('disposed')
		expect(provider.calls).toHaveLength(1)
	})

	it('returns stopped false when there is no work to stop', async () => {
		const { runtime } = makeRuntime()
		const reply = await runtime.request({
			type: 'stop',
			workspaceId: 'workspace-1',
			requestId: 'req-stop',
		})
		expect(reply).toEqual({
			ok: true,
			workspaceId: 'workspace-1',
			requestId: 'req-stop',
			result: { stopped: false },
		})
	})
})
