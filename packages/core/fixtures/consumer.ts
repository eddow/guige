import type {
	ActivationResult,
	AgentEvent,
	AgentEventListener,
	CheckedReference,
	CheckFailure,
	CheckRequest,
	CheckResult,
	EventSubscription,
	InspectRequest,
	MailboxAppendRequest,
	MailboxReplayRequest,
	MailboxReplayResult,
	Publication,
	RecordEntry,
	RecordReference,
	RuntimeReply,
	RuntimeRequest,
	RuntimeTransport,
	StopRequest,
	SubmitRequest,
	WorkspaceStorage,
} from '@guige/core'

// Node and DOM globals stay unavailable to portable consumers.
// @ts-expect-error Node globals require an explicit package opt-in.
export const nodeCwd = process.cwd()
// @ts-expect-error DOM globals are not part of the portable base.
export const domWindow = window.location

export const submitRequest: SubmitRequest = {
	type: 'submit',
	workspaceId: 'workspace-1',
	requestId: 'request-1',
	message: { prompt: 'build a view', tags: ['ui', 1, true, null] },
}

export const stopRequest: StopRequest = {
	type: 'stop',
	workspaceId: 'workspace-1',
	requestId: 'request-2',
}

export const inspectRequest: InspectRequest = {
	type: 'inspect',
	workspaceId: 'workspace-1',
	requestId: 'request-3',
}

// @ts-expect-error A request without a workspace ID is rejected.
export const missingWorkspace: SubmitRequest = {
	type: 'submit',
	requestId: 'request-4',
	message: 'hello',
}

// @ts-expect-error A request without a request ID is rejected.
export const missingRequest: InspectRequest = {
	type: 'inspect',
	workspaceId: 'workspace-1',
}

export const functionPayload: SubmitRequest = {
	type: 'submit',
	workspaceId: 'workspace-1',
	requestId: 'request-5',
	// @ts-expect-error Function payloads are not JSON-compatible.
	message: () => 'not JSON',
}

export const event: AgentEvent<{ changeId: string }> = {
	id: 'event-1',
	sequence: 1,
	timestamp: '2026-12-30T05:00:00.000Z',
	source: 'human',
	name: 'investigate',
	payload: { changeId: 'change-1' },
	correlationId: 'request-1',
}

export async function runConsumer(
	transport: RuntimeTransport,
	storage: WorkspaceStorage,
	publication: Publication
): Promise<void> {
	const request: RuntimeRequest = submitRequest
	const reply: RuntimeReply = await transport.request(request)
	const listener: AgentEventListener = (incoming: AgentEvent) => {
		void incoming.sequence
	}
	const subscription: EventSubscription = transport.subscribe('workspace-1', listener)
	subscription()

	const reference: RecordReference = {
		workspaceId: 'workspace-1',
		collection: 'changes',
		recordId: 'change-1',
	}
	const record: RecordEntry = {
		...reference,
		value: { title: 'Contract', status: 'pending' },
	}
	await storage.writeRecord(record)
	const read = await storage.readRecord(reference)

	const append: MailboxAppendRequest = { workspaceId: 'workspace-1', event }
	await storage.appendEvent(append)
	const replayRequest: MailboxReplayRequest = { workspaceId: 'workspace-1', cursor: 0 }
	const replay: MailboxReplayResult = await storage.replayEvents(replayRequest)

	const checkRequest: CheckRequest = {
		workspaceId: 'workspace-1',
		candidateId: 'revision-draft',
		baseId: 'revision-active',
	}
	const check: CheckResult = await publication.check(checkRequest)
	if (check.ok) {
		const checked: CheckedReference = check
		const result: ActivationResult = await publication.publish(checked)
		switch (result.status) {
			case 'activated':
				void result.revisionId
				break
			case 'conflict':
				void result.currentRevisionId
				break
			case 'validation_failed':
				void result.diagnostics
				break
			case 'incompatible':
				void result.reason
				break
			default: {
				const exhaustive: never = result
				throw new Error(String(exhaustive))
			}
		}
	}

	void reply
	void read
	void replay
}

export function rejectFailedCheck(publication: Publication, failed: CheckFailure): void {
	// @ts-expect-error A failed check lacks the checked-reference discriminant.
	void publication.publish(failed)
}
