// Portable contracts shared by desktop and browser hosts. All values crossing
// a runtime transport are JSON-compatible; platform imports stay outside this package.

export type JsonPrimitive = string | number | boolean | null
export type JsonObject = { readonly [key: string]: JsonValue }
export type JsonArray = readonly JsonValue[]
export type JsonValue = JsonPrimitive | JsonArray | JsonObject

export type WorkspaceId = string
export type RequestId = string
export type EventId = string
export type RevisionId = string
export type CollectionName = string
export type RecordId = string

/** Product runtime states exposed by the host. */
export type RuntimeStatus = 'idle' | 'running' | 'waiting' | 'paused' | 'failed'

/** Discriminated request payloads sent from a host or shell to the runtime. */
export type RequestBase = {
	readonly workspaceId: WorkspaceId
	readonly requestId: RequestId
}

export type SubmitRequest = RequestBase & {
	readonly type: 'submit'
	readonly message: JsonValue
}

export type StopRequest = RequestBase & {
	readonly type: 'stop'
}

export type ResumeRequest = RequestBase & {
	readonly type: 'resume'
}

export type InspectRequest = RequestBase & {
	readonly type: 'inspect'
}

export type RuntimeRequest = SubmitRequest | StopRequest | ResumeRequest | InspectRequest
export type RuntimeRequestType = RuntimeRequest['type']

export type SubmitResult = { readonly accepted: boolean }
export type StopResult = { readonly stopped: boolean }
export type ResumeResult = { readonly resumed: boolean }
export type InspectResult = { readonly status: RuntimeStatus }

export type RuntimeRequestMap = {
	submit: SubmitRequest
	stop: StopRequest
	resume: ResumeRequest
	inspect: InspectRequest
}

export type RuntimeRequestResultMap = {
	submit: SubmitResult
	stop: StopResult
	resume: ResumeResult
	inspect: InspectResult
}

export type RequestOf<T extends RuntimeRequestType> = RuntimeRequestMap[T]

export type RuntimeFailure = {
	readonly code: string
	readonly message: string
	readonly details?: JsonValue
}

export type SuccessReply<T extends JsonValue = JsonValue> = {
	readonly ok: true
	readonly workspaceId: WorkspaceId
	readonly requestId: RequestId
	readonly result: T
}

export type FailureReply = {
	readonly ok: false
	readonly workspaceId: WorkspaceId
	readonly requestId: RequestId
	readonly failure: RuntimeFailure
}

export type RuntimeReply<T extends JsonValue = JsonValue> = SuccessReply<T> | FailureReply
export type ReplyOf<T extends RuntimeRequestType> = RuntimeReply<RuntimeRequestResultMap[T]>
export type ReplyFor<R extends RuntimeRequest> = RuntimeReply<RuntimeRequestResultMap[R['type']]>

export type EventSource = 'human' | 'data' | 'capacity' | 'system'

export type AgentEvent<T extends JsonValue = JsonValue> = {
	readonly id: EventId
	readonly sequence: number
	readonly timestamp: string
	readonly source: EventSource
	readonly name: string
	readonly payload: T
	readonly correlationId?: string
}

export type TurnOutcome = 'completed' | 'interrupted' | 'failed'

export type MessageAcceptedPayload = {
	readonly messageId: string
	readonly text: string
	readonly queued: boolean
}

export type TurnStartedPayload = {
	readonly messageId: string
}

export type ReplyDeltaPayload = {
	readonly messageId: string
	readonly text: string
}

export type ReplyEndedPayload = {
	readonly messageId: string
	readonly outcome: TurnOutcome
	readonly error?: string
}

export type RuntimeStatusPayload = {
	readonly status: RuntimeStatus
}

export type ConversationEventName =
	'message.accepted' | 'turn.started' | 'reply.delta' | 'reply.ended' | 'runtime.status'

export type MessageAcceptedEvent = AgentEvent<MessageAcceptedPayload> & {
	readonly source: 'human'
	readonly name: 'message.accepted'
}

export type TurnStartedEvent = AgentEvent<TurnStartedPayload> & {
	readonly source: 'system'
	readonly name: 'turn.started'
}

export type ReplyDeltaEvent = AgentEvent<ReplyDeltaPayload> & {
	readonly source: 'system'
	readonly name: 'reply.delta'
}

export type ReplyEndedEvent = AgentEvent<ReplyEndedPayload> & {
	readonly source: 'system'
	readonly name: 'reply.ended'
}

export type RuntimeStatusEvent = AgentEvent<RuntimeStatusPayload> & {
	readonly source: 'system'
	readonly name: 'runtime.status'
}

export type ConversationEvent =
	MessageAcceptedEvent | TurnStartedEvent | ReplyDeltaEvent | ReplyEndedEvent | RuntimeStatusEvent

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasEnvelope(
	event: unknown,
	source: EventSource,
	name: ConversationEventName
): event is AgentEvent {
	if (!isRecord(event)) return false
	if (typeof event.id !== 'string') return false
	if (typeof event.sequence !== 'number' || !Number.isFinite(event.sequence)) return false
	if (typeof event.timestamp !== 'string') return false
	if (event.source !== source) return false
	if (event.name !== name) return false
	if ('correlationId' in event && event.correlationId !== undefined) {
		if (typeof event.correlationId !== 'string') return false
	}
	return isRecord(event.payload)
}

const runtimeStatuses: readonly RuntimeStatus[] = ['idle', 'running', 'waiting', 'paused', 'failed']

const turnOutcomes: readonly TurnOutcome[] = ['completed', 'interrupted', 'failed']

export function isMessageAcceptedEvent(event: unknown): event is MessageAcceptedEvent {
	if (!hasEnvelope(event, 'human', 'message.accepted')) return false
	const payload = event.payload as Record<string, unknown>
	return (
		typeof payload.messageId === 'string' &&
		typeof payload.text === 'string' &&
		typeof payload.queued === 'boolean'
	)
}

export function isTurnStartedEvent(event: unknown): event is TurnStartedEvent {
	if (!hasEnvelope(event, 'system', 'turn.started')) return false
	return typeof (event.payload as Record<string, unknown>).messageId === 'string'
}

export function isReplyDeltaEvent(event: unknown): event is ReplyDeltaEvent {
	if (!hasEnvelope(event, 'system', 'reply.delta')) return false
	const payload = event.payload as Record<string, unknown>
	return typeof payload.messageId === 'string' && typeof payload.text === 'string'
}

export function isReplyEndedEvent(event: unknown): event is ReplyEndedEvent {
	if (!hasEnvelope(event, 'system', 'reply.ended')) return false
	const payload = event.payload as Record<string, unknown>
	if (typeof payload.messageId !== 'string') return false
	if (typeof payload.outcome !== 'string') return false
	if (!turnOutcomes.includes(payload.outcome as TurnOutcome)) return false
	if (payload.error !== undefined && typeof payload.error !== 'string') return false
	return true
}

export function isRuntimeStatusEvent(event: unknown): event is RuntimeStatusEvent {
	if (!hasEnvelope(event, 'system', 'runtime.status')) return false
	const payload = event.payload as Record<string, unknown>
	return (
		typeof payload.status === 'string' && runtimeStatuses.includes(payload.status as RuntimeStatus)
	)
}

export function isConversationEvent(event: unknown): event is ConversationEvent {
	return (
		isMessageAcceptedEvent(event) ||
		isTurnStartedEvent(event) ||
		isReplyDeltaEvent(event) ||
		isReplyEndedEvent(event) ||
		isRuntimeStatusEvent(event)
	)
}

export type AgentEventListener = (event: AgentEvent) => void
export type Unsubscribe = () => void

/** A callable unsubscribe function scoped to the subscribed workspace. */
export interface EventSubscription {
	readonly workspaceId: WorkspaceId
	(): void
}

export interface RuntimeTransport {
	request<R extends RuntimeRequest>(request: R): Promise<ReplyFor<R>>
	subscribe(workspaceId: WorkspaceId, listener: AgentEventListener): EventSubscription
}

export type RecordScope = {
	readonly workspaceId: WorkspaceId
	readonly collection: CollectionName
}

export type RecordReference = RecordScope & {
	readonly recordId: RecordId
}

export type RecordEntry = RecordReference & {
	readonly value: JsonValue
}

export interface RecordStore {
	readRecord(reference: RecordReference): Promise<RecordEntry | undefined>
	readRecords(scope: RecordScope): Promise<readonly RecordEntry[]>
	writeRecord(entry: RecordEntry): Promise<RecordEntry>
}

export type MailboxCursor = number

export type MailboxAppendRequest = {
	readonly workspaceId: WorkspaceId
	readonly event: AgentEvent
}

export type MailboxReplayRequest = {
	readonly workspaceId: WorkspaceId
	/** Replay events whose sequence is greater than this cursor. */
	readonly cursor: MailboxCursor
}

export type MailboxReplayResult = {
	readonly workspaceId: WorkspaceId
	readonly events: readonly AgentEvent[]
	readonly cursor: MailboxCursor
}

export interface MailboxStore {
	appendEvent(request: MailboxAppendRequest): Promise<void>
	replayEvents(request: MailboxReplayRequest): Promise<MailboxReplayResult>
}

/** Workspace-scoped persistence port, independent of source revision activation. */
export interface WorkspaceStorage extends RecordStore, MailboxStore {}

export type SourceLocation = {
	readonly line: number
	readonly column: number
}

export type CheckDiagnostic = {
	readonly path: string
	readonly location: SourceLocation
	readonly reason: string
}

export type CheckRequest = {
	readonly workspaceId: WorkspaceId
	readonly candidateId: RevisionId
	readonly baseId: RevisionId
}

/** A successfully checked candidate/base pair that may be passed to publish or restore. */
export type CheckedReference = {
	readonly ok: true
	readonly workspaceId: WorkspaceId
	readonly candidateId: RevisionId
	readonly baseId: RevisionId
}

export type CheckedCandidate = CheckedReference
export type CheckSuccess = CheckedReference

export type CheckFailure = {
	readonly ok: false
	readonly workspaceId: WorkspaceId
	readonly candidateId: RevisionId
	readonly baseId: RevisionId
	readonly diagnostics: readonly CheckDiagnostic[]
}

export type CheckResult = CheckedReference | CheckFailure

export type ActivationSuccess = {
	readonly status: 'activated'
	readonly workspaceId: WorkspaceId
	readonly revisionId: RevisionId
}

export type ActivationConflict = {
	readonly status: 'conflict'
	readonly workspaceId: WorkspaceId
	readonly expectedBaseId: RevisionId
	readonly currentRevisionId: RevisionId
}

export type ActivationValidationFailure = {
	readonly status: 'validation_failed'
	readonly workspaceId: WorkspaceId
	readonly diagnostics: readonly CheckDiagnostic[]
}

export type ActivationIncompatible = {
	readonly status: 'incompatible'
	readonly workspaceId: WorkspaceId
	readonly reason: string
}

export type ActivationResult =
	ActivationSuccess | ActivationConflict | ActivationValidationFailure | ActivationIncompatible

export type PublishResult = ActivationResult
export type RestoreResult = ActivationResult

export interface Publication {
	check(request: CheckRequest): Promise<CheckResult>
	publish(reference: CheckedReference): Promise<PublishResult>
	restore(reference: CheckedReference): Promise<RestoreResult>
}
