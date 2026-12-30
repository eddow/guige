import type {
	AgentEvent,
	MessageAcceptedEvent,
	ReplyDeltaEvent,
	ReplyEndedEvent,
	RuntimeStatusEvent,
	TurnStartedEvent,
} from '@guige/core'
import {
	isConversationEvent,
	isMessageAcceptedEvent,
	isReplyDeltaEvent,
	isReplyEndedEvent,
	isRuntimeStatusEvent,
	isTurnStartedEvent,
} from '@guige/core'
import { describe, expect, it } from 'vitest'

const envelope = {
	id: 'event-1',
	sequence: 1,
	timestamp: '2026-12-30T05:00:00.000Z',
	correlationId: 'request-1',
}

const accepted: MessageAcceptedEvent = {
	...envelope,
	source: 'human',
	name: 'message.accepted',
	payload: { messageId: 'message-1', text: 'hello', queued: false },
}

const started: TurnStartedEvent = {
	...envelope,
	source: 'system',
	name: 'turn.started',
	payload: { messageId: 'reply-1' },
}

const delta: ReplyDeltaEvent = {
	...envelope,
	source: 'system',
	name: 'reply.delta',
	payload: { messageId: 'reply-1', text: 'hel' },
}

const ended: ReplyEndedEvent = {
	...envelope,
	source: 'system',
	name: 'reply.ended',
	payload: { messageId: 'reply-1', outcome: 'completed' },
}

const failed: ReplyEndedEvent = {
	...envelope,
	source: 'system',
	name: 'reply.ended',
	payload: { messageId: 'reply-1', outcome: 'failed', error: 'boom' },
}

const status: RuntimeStatusEvent = {
	...envelope,
	source: 'system',
	name: 'runtime.status',
	payload: { status: 'running' },
}

function withPayload(event: AgentEvent, payload: unknown): unknown {
	return { ...event, payload }
}

describe('conversation event guards', () => {
	it('accepts the five valid conversation event variants', () => {
		expect(isMessageAcceptedEvent(accepted)).toBe(true)
		expect(isTurnStartedEvent(started)).toBe(true)
		expect(isReplyDeltaEvent(delta)).toBe(true)
		expect(isReplyEndedEvent(ended)).toBe(true)
		expect(isReplyEndedEvent(failed)).toBe(true)
		expect(isRuntimeStatusEvent(status)).toBe(true)
		expect(isConversationEvent(accepted)).toBe(true)
		expect(isConversationEvent(status)).toBe(true)
	})

	it('rejects malformed payloads and envelopes', () => {
		expect(isMessageAcceptedEvent(withPayload(accepted, { messageId: 'm', queued: false }))).toBe(
			false
		)
		expect(
			isMessageAcceptedEvent(withPayload(accepted, { messageId: 1, text: 'x', queued: false }))
		).toBe(false)
		expect(
			isMessageAcceptedEvent(withPayload(accepted, { messageId: 'm', text: 'x', queued: 'no' }))
		).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, payload: 'plain' })).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, payload: null })).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, payload: [] })).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, source: 'system' })).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, name: 'turn.started' })).toBe(false)
		expect(isMessageAcceptedEvent({ ...accepted, correlationId: 7 })).toBe(false)
		expect(isMessageAcceptedEvent(null)).toBe(false)

		expect(isTurnStartedEvent(withPayload(started, { messageId: 3 }))).toBe(false)
		expect(isTurnStartedEvent(withPayload(started, {}))).toBe(false)
		expect(isTurnStartedEvent({ ...started, source: 'human' })).toBe(false)

		expect(isReplyDeltaEvent(withPayload(delta, { messageId: 'r', text: 5 }))).toBe(false)
		expect(isReplyDeltaEvent(withPayload(delta, { text: 'x' }))).toBe(false)

		expect(isReplyEndedEvent(withPayload(ended, { messageId: 'r', outcome: 'cancelled' }))).toBe(
			false
		)
		expect(
			isReplyEndedEvent(withPayload(ended, { messageId: 'r', outcome: 'failed', error: 1 }))
		).toBe(false)
		expect(isReplyEndedEvent(withPayload(ended, { outcome: 'completed' }))).toBe(false)

		expect(isRuntimeStatusEvent(withPayload(status, { status: 'unknown' }))).toBe(false)
		expect(isRuntimeStatusEvent(withPayload(status, { status: 1 }))).toBe(false)
		expect(isRuntimeStatusEvent(withPayload(status, {}))).toBe(false)

		expect(isConversationEvent({ ...accepted, name: 'other' })).toBe(false)
		expect(isConversationEvent(undefined)).toBe(false)
	})
})
