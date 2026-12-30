# @guige/core

Portable TypeScript contracts and runtime guards shared by GuiGE hosts, runtimes, adapters and browser shells. The package exports portable types and event guards, targets ES2023 without Node or DOM ambient globals, and uses JSON-compatible payloads so local and remote transports can share the same examples.

## Runtime requests and transport

```ts
import type {
	AgentEvent,
	AgentEventListener,
	EventSubscription,
	RuntimeReply,
	RuntimeRequest,
	RuntimeTransport,
	SubmitRequest,
} from '@guige/core'

async function sendAndSubscribe(transport: RuntimeTransport): Promise<void> {
	const submit: SubmitRequest = {
		type: 'submit',
		workspaceId: 'workspace-1',
		requestId: 'request-1',
		message: { prompt: 'build a view' },
	}
	const reply: RuntimeReply = await transport.request(submit)
	void reply

	const listener: AgentEventListener = (event: AgentEvent) => {
		console.log(event.sequence, event.name, event.payload)
	}
	const subscription: EventSubscription = transport.subscribe('workspace-1', listener)
	subscription() // unsubscribe
}
```

`stop`, `resume` and `inspect` are members of the same `RuntimeRequest` discriminated union. Every reply carries both `workspaceId` and `requestId`; failures carry a `code` and `message`. Event timestamps may be equal, so use `sequence` for ordering and replay.

## Conversation events

`ConversationEvent` is a discriminated union of the five conversation lifecycle events:

| Variant | Source | Name | Payload |
| --- | --- | --- | --- |
| `MessageAcceptedEvent` | `human` | `message.accepted` | `{ messageId, text, queued }` |
| `TurnStartedEvent` | `system` | `turn.started` | `{ messageId }` |
| `ReplyDeltaEvent` | `system` | `reply.delta` | `{ messageId, text }` |
| `ReplyEndedEvent` | `system` | `reply.ended` | `{ messageId, outcome, error? }` |
| `RuntimeStatusEvent` | `system` | `runtime.status` | `{ status }` |

`TurnOutcome` is `completed`, `interrupted` or `failed`. A submit `requestId` is carried as `correlationId` throughout the turn. The accepted user `messageId` is distinct from the single assistant `messageId` shared by `turn.started`, `reply.delta` and `reply.ended`.

Use the guards `isMessageAcceptedEvent`, `isTurnStartedEvent`, `isReplyDeltaEvent`, `isReplyEndedEvent`, `isRuntimeStatusEvent` and `isConversationEvent` at wire boundaries; they validate the envelope and reject malformed payloads.

```ts
import {
	isConversationEvent,
	isReplyDeltaEvent,
	type AgentEvent,
} from '@guige/core'

function inspectEvent(event: AgentEvent): string | undefined {
	if (!isConversationEvent(event)) return undefined
	if (isReplyDeltaEvent(event)) return event.payload.text
	return event.name
}
```

## Persistence and mailbox

```ts
import type {
	MailboxAppendRequest,
	MailboxReplayRequest,
	RecordReference,
	WorkspaceStorage,
} from '@guige/core'

async function persist(storage: WorkspaceStorage): Promise<void> {
	const reference: RecordReference = {
		workspaceId: 'workspace-1',
		collection: 'changes',
		recordId: 'change-1',
	}
	await storage.writeRecord({ ...reference, value: { status: 'pending' } })
	await storage.readRecord(reference)

	const append: MailboxAppendRequest = {
		workspaceId: 'workspace-1',
		event: {
			id: 'event-1',
			sequence: 1,
			timestamp: '2026-12-30T05:00:00.000Z',
			source: 'human',
			name: 'investigate',
			payload: { changeId: 'change-1' },
		},
	}
	await storage.appendEvent(append)

	const replayRequest: MailboxReplayRequest = { workspaceId: 'workspace-1', cursor: 0 }
	await storage.replayEvents(replayRequest)
}
```

Record and mailbox calls are workspace-scoped and do not require source revision IDs. Replay is addressed by workspace and sequence cursor only.

## Checks, publication and source-only restore

```ts
import type {
	ActivationResult,
	CheckedReference,
	CheckRequest,
	Publication,
} from '@guige/core'

async function activate(publication: Publication): Promise<ActivationResult> {
	const request: CheckRequest = {
		workspaceId: 'workspace-1',
		candidateId: 'revision-draft',
		baseId: 'revision-active',
	}
	const check = await publication.check(request)
	if (!check.ok) {
		// Diagnostics expose path, location and reason; this value is not a CheckedReference.
		console.error(check.diagnostics)
		return { status: 'validation_failed', workspaceId: request.workspaceId, diagnostics: check.diagnostics }
	}
	const checked: CheckedReference = check
	return publication.publish(checked)
}
```

`publish` and `restore` accept only `CheckedReference` values emitted by a passing check. A failed check cannot be passed as a checked reference at compile time. An activation result distinguishes `activated`, `conflict` (stale base), `validation_failed` (diagnostics) and `incompatible` (blocked until a migration or compatible version exists).

## Host validation and restore semantics

Types disappear at runtime. Hosts must validate every incoming request, event and stored record as JSON at the wire boundary, bind trusted caller identity outside user-controlled messages, and recheck candidate freshness against the active base before publishing or restoring.

Restore is source-only. Activating an earlier checked source revision preserves workspace records, chat, pending mailbox events and completed external operations. Incompatible data blocks activation with `incompatible`. After a restore, consumers replay mailbox events with a `MailboxReplayRequest` containing the workspace ID and sequence cursor, without naming a source revision.
