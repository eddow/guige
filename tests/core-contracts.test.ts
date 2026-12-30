import type {
	ActivationResult,
	AgentEvent,
	AgentEventListener,
	CheckedReference,
	CheckRequest,
	CheckResult,
	EventSubscription,
	InspectRequest,
	MailboxAppendRequest,
	MailboxReplayRequest,
	MailboxReplayResult,
	Publication,
	PublishResult,
	RecordEntry,
	RecordReference,
	RecordScope,
	ReplyFor,
	RestoreResult,
	ResumeRequest,
	RuntimeReply,
	RuntimeRequest,
	RuntimeTransport,
	StopRequest,
	SubmitRequest,
	WorkspaceId,
	WorkspaceStorage,
} from '@guige/core'
import { describe, expect, it } from 'vitest'

function roundTrip<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T
}

class FakeTransport implements RuntimeTransport {
	readonly requests: RuntimeRequest[] = []
	private readonly pending: Array<(reply: RuntimeReply) => void> = []
	private readonly subscribers = new Map<WorkspaceId, Set<AgentEventListener>>()

	request<R extends RuntimeRequest>(request: R): Promise<ReplyFor<R>> {
		this.requests.push(roundTrip(request))
		return new Promise<ReplyFor<R>>((resolve) => {
			this.pending.push((reply) => resolve(reply as ReplyFor<R>))
		})
	}

	deliver(index: number, reply: RuntimeReply): void {
		const resolve = this.pending[index]
		if (!resolve) throw new Error(`No pending request at index ${index}`)
		resolve(roundTrip(reply))
	}

	subscribe(workspaceId: WorkspaceId, listener: AgentEventListener): EventSubscription {
		const listeners = this.subscribers.get(workspaceId) ?? new Set<AgentEventListener>()
		listeners.add(listener)
		this.subscribers.set(workspaceId, listeners)
		const subscription: EventSubscription = Object.assign(
			() => {
				listeners.delete(listener)
				if (listeners.size === 0) this.subscribers.delete(workspaceId)
			},
			{ workspaceId }
		)
		return subscription
	}

	emit(workspaceId: WorkspaceId, event: AgentEvent): void {
		for (const listener of this.subscribers.get(workspaceId) ?? []) listener(event)
	}
}

function makeEvent(sequence: number, overrides: Partial<AgentEvent> = {}): AgentEvent {
	return {
		id: `event-${sequence}`,
		sequence,
		timestamp: '2026-12-30T05:00:00.000Z',
		source: 'human',
		name: 'command',
		payload: { sequence },
		...overrides,
	}
}

class MemoryStorage implements WorkspaceStorage {
	private readonly records = new Map<string, RecordEntry>()
	private readonly mailboxes = new Map<WorkspaceId, AgentEvent[]>()

	async readRecord(reference: RecordReference): Promise<RecordEntry | undefined> {
		return this.records.get(recordKey(reference))
	}

	async readRecords(scope: RecordScope): Promise<readonly RecordEntry[]> {
		return [...this.records.values()].filter(
			(entry) => entry.workspaceId === scope.workspaceId && entry.collection === scope.collection
		)
	}

	async writeRecord(entry: RecordEntry): Promise<RecordEntry> {
		this.records.set(recordKey(entry), entry)
		return entry
	}

	async appendEvent(request: MailboxAppendRequest): Promise<void> {
		const events = this.mailboxes.get(request.workspaceId) ?? []
		events.push(request.event)
		events.sort((left, right) => left.sequence - right.sequence)
		this.mailboxes.set(request.workspaceId, events)
	}

	async replayEvents(request: MailboxReplayRequest): Promise<MailboxReplayResult> {
		const events = (this.mailboxes.get(request.workspaceId) ?? []).filter(
			(event) => event.sequence > request.cursor
		)
		return {
			workspaceId: request.workspaceId,
			events,
			cursor: events.at(-1)?.sequence ?? request.cursor,
		}
	}
}

function recordKey(reference: RecordReference): string {
	return `${reference.workspaceId}:${reference.collection}:${reference.recordId}`
}

class FakePublication implements Publication {
	checkResult: CheckResult
	publishResult: PublishResult = {
		status: 'activated',
		workspaceId: 'workspace-1',
		revisionId: 'revision-2',
	}
	restoreResult: RestoreResult = {
		status: 'activated',
		workspaceId: 'workspace-1',
		revisionId: 'revision-1',
	}

	constructor(checkResult: CheckResult) {
		this.checkResult = checkResult
	}

	async check(_request: CheckRequest): Promise<CheckResult> {
		return this.checkResult
	}

	async publish(_reference: CheckedReference): Promise<PublishResult> {
		return this.publishResult
	}

	async restore(_reference: CheckedReference): Promise<RestoreResult> {
		return this.restoreResult
	}
}

function describeActivation(result: ActivationResult): string {
	switch (result.status) {
		case 'activated':
			return `activated:${result.revisionId}`
		case 'conflict':
			return `conflict:${result.expectedBaseId}:${result.currentRevisionId}`
		case 'validation_failed':
			return `validation_failed:${result.diagnostics[0]?.reason ?? 'none'}`
		case 'incompatible':
			return `incompatible:${result.reason}`
		default: {
			const exhaustive: never = result
			return exhaustive
		}
	}
}

describe('runtime transport contracts', () => {
	it('round-trips all four requests and correlates reversed success and failure replies', async () => {
		const transport = new FakeTransport()
		const workspaceId = 'workspace-1'
		const inspect: InspectRequest = { type: 'inspect', workspaceId, requestId: 'req-inspect' }
		const submit: SubmitRequest = {
			type: 'submit',
			workspaceId,
			requestId: 'req-submit',
			message: { prompt: 'run', flags: [true, null, 2] },
		}

		const inspectPending = transport.request(inspect)
		const submitPending = transport.request(submit)
		transport.deliver(1, {
			ok: false,
			workspaceId,
			requestId: 'req-submit',
			failure: { code: 'busy', message: 'runtime busy' },
		})
		transport.deliver(0, {
			ok: true,
			workspaceId,
			requestId: 'req-inspect',
			result: { status: 'running' },
		})

		const inspectReply = await inspectPending
		const submitReply = await submitPending
		expect(inspectReply).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-inspect',
			result: { status: 'running' },
		})
		expect(submitReply.ok).toBe(false)
		if (submitReply.ok) throw new Error('Expected submit failure')
		expect(submitReply.workspaceId).toBe(workspaceId)
		expect(submitReply.requestId).toBe('req-submit')
		expect(submitReply.failure).toMatchObject({ code: 'busy', message: 'runtime busy' })
		expect(roundTrip(submitReply)).toEqual(submitReply)

		const stop: StopRequest = { type: 'stop', workspaceId, requestId: 'req-stop' }
		const resume: ResumeRequest = { type: 'resume', workspaceId, requestId: 'req-resume' }
		const stopPending = transport.request(stop)
		const resumePending = transport.request(resume)
		transport.deliver(2, {
			ok: true,
			workspaceId,
			requestId: 'req-stop',
			result: { stopped: true },
		})
		transport.deliver(3, {
			ok: true,
			workspaceId,
			requestId: 'req-resume',
			result: { resumed: true },
		})
		expect(await stopPending).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-stop',
			result: { stopped: true },
		})
		expect(await resumePending).toEqual({
			ok: true,
			workspaceId,
			requestId: 'req-resume',
			result: { resumed: true },
		})
		expect(transport.requests).toEqual([inspect, submit, stop, resume])
	})

	it('orders equal-timestamp events by sequence and unsubscribes within the workspace', () => {
		const transport = new FakeTransport()
		const workspaceId = 'workspace-1'
		const received: AgentEvent[] = []
		const subscription = transport.subscribe(workspaceId, (event) => received.push(event))
		expect(subscription.workspaceId).toBe(workspaceId)

		const timestamp = '2026-12-30T05:00:00.000Z'
		const second = makeEvent(2, { timestamp, source: 'data', name: 'changed', id: 'event-2' })
		const first = makeEvent(1, {
			timestamp,
			source: 'human',
			name: 'command',
			id: 'event-1',
			correlationId: 'req-1',
		})
		transport.emit('workspace-2', first)
		transport.emit(workspaceId, second)
		transport.emit(workspaceId, first)

		expect(received).toHaveLength(2)
		expect(received.every((event) => event.timestamp === timestamp)).toBe(true)
		expect(
			[...received]
				.sort((left, right) => left.sequence - right.sequence)
				.map((event) => event.sequence)
		).toEqual([1, 2])

		subscription()
		transport.emit(workspaceId, makeEvent(3, { id: 'event-3', source: 'system', name: 'restored' }))
		expect(received).toHaveLength(2)
	})
})

describe('persistence contracts', () => {
	it('reads and writes workspace-scoped records and replays mailbox events by cursor', async () => {
		const storage = new MemoryStorage()
		const reference: RecordReference = {
			workspaceId: 'workspace-1',
			collection: 'changes',
			recordId: 'change-1',
		}
		const otherReference: RecordReference = {
			workspaceId: 'workspace-2',
			collection: 'changes',
			recordId: 'change-1',
		}
		const entry: RecordEntry = { ...reference, value: { status: 'pending' } }
		await storage.writeRecord(entry)
		await storage.writeRecord({ ...otherReference, value: { status: 'done' } })
		expect(await storage.readRecord(reference)).toEqual(entry)
		expect(
			await storage.readRecords({ workspaceId: 'workspace-1', collection: 'changes' })
		).toEqual([entry])

		await storage.appendEvent({ workspaceId: 'workspace-1', event: makeEvent(2) })
		await storage.appendEvent({ workspaceId: 'workspace-1', event: makeEvent(1) })
		await storage.appendEvent({ workspaceId: 'workspace-2', event: makeEvent(1) })
		const replay = await storage.replayEvents({ workspaceId: 'workspace-1', cursor: 1 })
		expect(replay.workspaceId).toBe('workspace-1')
		expect(replay.events.map((event) => event.sequence)).toEqual([2])
		expect(replay.cursor).toBe(2)
	})

	it('replays events after a source restore using only workspace and cursor', async () => {
		const storage = new MemoryStorage()
		const workspaceId = 'workspace-1'
		await storage.appendEvent({ workspaceId, event: makeEvent(5) })
		await storage.appendEvent({ workspaceId, event: makeEvent(6) })

		const restore: RestoreResult = { status: 'activated', workspaceId, revisionId: 'revision-old' }
		expect(restore.status).toBe('activated')
		const replayRequest: MailboxReplayRequest = { workspaceId, cursor: 5 }
		expect(Object.keys(replayRequest).sort()).toEqual(['cursor', 'workspaceId'])
		const replay = await storage.replayEvents(replayRequest)
		expect(replay.workspaceId).toBe(workspaceId)
		expect(replay.events.map((event) => event.sequence)).toEqual([6])
		expect(replay.cursor).toBe(6)
	})
})

describe('publication contracts', () => {
	const workspaceId = 'workspace-1'
	const checkRequest: CheckRequest = {
		workspaceId,
		candidateId: 'revision-draft',
		baseId: 'revision-active',
	}

	it('reports failed check diagnostics with path, location and reason', async () => {
		const publication = new FakePublication({
			ok: false,
			workspaceId,
			candidateId: checkRequest.candidateId,
			baseId: checkRequest.baseId,
			diagnostics: [
				{
					path: 'views/home.ts',
					location: { line: 12, column: 4 },
					reason: 'unknown command target',
				},
			],
		})
		const check = await publication.check(checkRequest)
		expect(check.ok).toBe(false)
		if (check.ok) throw new Error('Expected failed check')
		expect(check.diagnostics[0]?.path).toBe('views/home.ts')
		expect(check.diagnostics[0]?.location).toEqual({ line: 12, column: 4 })
		expect(check.diagnostics[0]?.reason).toBe('unknown command target')
	})

	it('handles success, conflict, validation failure and incompatible activation exhaustively', async () => {
		const publication = new FakePublication({
			ok: true,
			workspaceId,
			candidateId: checkRequest.candidateId,
			baseId: checkRequest.baseId,
		})
		const check = await publication.check(checkRequest)
		if (!check.ok) throw new Error('Expected passing check')
		const checked: CheckedReference = check

		publication.publishResult = { status: 'activated', workspaceId, revisionId: 'revision-2' }
		expect(describeActivation(await publication.publish(checked))).toBe('activated:revision-2')

		publication.publishResult = {
			status: 'conflict',
			workspaceId,
			expectedBaseId: 'revision-active',
			currentRevisionId: 'revision-3',
		}
		expect(describeActivation(await publication.publish(checked))).toBe(
			'conflict:revision-active:revision-3'
		)

		publication.publishResult = {
			status: 'validation_failed',
			workspaceId,
			diagnostics: [
				{
					path: 'queries/pending.ts',
					location: { line: 3, column: 1 },
					reason: 'stale check',
				},
			],
		}
		expect(describeActivation(await publication.publish(checked))).toBe(
			'validation_failed:stale check'
		)

		publication.publishResult = {
			status: 'incompatible',
			workspaceId,
			reason: 'record schema version 2 requires migration',
		}
		expect(describeActivation(await publication.publish(checked))).toBe(
			'incompatible:record schema version 2 requires migration'
		)

		publication.restoreResult = {
			status: 'incompatible',
			workspaceId,
			reason: 'restored source expects older record schema',
		}
		const restore = await publication.restore(checked)
		expect(describeActivation(restore)).toBe(
			'incompatible:restored source expects older record schema'
		)
	})
})
