# GuiGE — GUI-generating environment — product and runtime specification

**Design draft 0.1 · 30 December 2026**

A human opens a console and describes a job. One conversational agent performs the work and builds the application through which the human follows, directs and reviews it. The agent can change that application as the job evolves. The human can leave, return, inspect the evidence and issue commands without reconstructing the conversation.

This document records the agreed product model. **Proposed** marks implementation choices added to make the design concrete. TypeScript examples describe intended contracts. Library compatibility and performance still need implementation tests. Section 12 lists open decisions.

## 1. Product boundaries

| Concept | Meaning |
|---|---|
| Workspace | A persistent application, its conversation, data, source history and configured capacities |
| Agent | The single conversational actor responsible for the workspace |
| View | A parameterless ArrowJS component registered in the navigation menu |
| Component | Reusable presentation code accepting props |
| Query | A computation over observable workspace data |
| Observation | A named query with a delivery policy and a remembered result |
| Command | An explicit intention invoked from the UI, console or program |
| Event | A fact delivered to the agent, potentially alongside other facts |
| Capacity | An installed interface to external operations, resources or events |
| Skill | Reusable instructions for accomplishing a task with available tools |
| PTC | Programmatic tool calling, where one model request supplies a program that can call multiple tools |

The core owns application development, data, events, conversation and capacity discovery. Domain rules belong to workspace code and skills. Subagents belong to external capacities. A travel workspace and a software review workspace must run on the same host.

## 2. Permanent shell and first interaction

The host provides a menu of published views, the selected view below it, and a Quake-style console that slides in from the side. A configurable shortcut and a visible control toggle the console. It remains accessible with an empty workspace, during publication and after a view crashes. Closing it preserves the conversation and active work.

The console supports free text, named commands and their arguments. The host exposes running, waiting, paused and failed states, stop and resume controls, capacity settings and revision recovery. Command completion and inspection of queued events are useful extensions.

1. An empty workspace opens with the console available. A first message is enough to start.
2. The agent discovers skills and capacities, identifies required inputs and begins the job.
3. It defines records, creates the first useful view and commands, tests them and publishes.
4. The menu updates. The agent continues working with the console closed.
5. The human can inspect records, issue a command or ask the agent to redesign part of the application.

Preserve the selected view by stable ID across publications where possible. If removed, select the first remaining view or show the empty state. A failed view must leave access to chat and recovery intact.

## 3. Execution model

The human and agent share one application state. The browser renders the current published application. A runtime owns the provider conversation, tool dispatch, event mailbox, persistent writes and publication. Generated code calls the runtime through a scoped bridge.

| Execution context | Lifetime | Typical task |
|---|---|---|
| PTC | One invocation | Import external results, summarize or transform records |
| Published UI | While mounted | Display reactive records and handle local input |
| Commands and event handlers | One invocation under a published revision | Perform deterministic work or send an intention to the agent |
| Conversational agent | Persistent session with discrete inference calls | Make decisions, use skills and revise the application |

A provider adapter can target OpenRouter or another compatible provider. The host assembles context, sends tool descriptions, dispatches validated calls, records results and continues the turn. Only one inference may be in flight for the conversation. Work arriving during inference waits for the next turn boundary. Runtime cancellation bypasses this queue.

**Deployment decision pending.** Browser execution can keep all application data locally and use a backend only for provider forwarding and inaccessible connectors. Browser suspension or closure can interrupt that runtime. Reliable execution through tab closure requires a persistent worker outside the page, such as a local Node.js service. An external capacity may keep working independently. On reconnect, reconcile its recorded job IDs before resuming the coordinator.

## 4. Virtual workspace and publication

The agent edits ordinary virtual files with familiar coding tools. Paths are scoped to this workspace. Physical storage is private to the host. A capacity grants any access to a user's actual disk, terminal or project.

| Virtual path | Purpose |
|---|---|
| `views/*.ts` | Menu entry points with stable ID, title and order |
| `components/*.ts` | Reusable ArrowJS components |
| `lib/*.ts` | Shared types, helpers and application logic |
| `queries/*.ts` | Pure named data selections |
| `commands/*.ts` | Named actions and input definitions |
| `observations/*.ts` | Listeners, policies and event handlers |
| `data/schema.ts` | Collection definitions and references |
| `skills/<name>/SKILL.md` | Workspace procedures with supporting resources |
| `workspace.ts` | Application registration and defaults |

### Tool contract

| Tool | Inputs and result |
|---|---|
| `list_files`, `search_files` | Scope and optional pattern → paths, matches and revisions |
| `read_file` | Path, optional range and revision → source and revision |
| `write_file`, `apply_diff`, `delete_file` | Path, expected revision and relevant content → new draft revision or conflict |
| `check` | Draft revision → type, import, schema and registration diagnostics |
| `preview` | Revision, view ID and fixture → isolated rendering, errors and optional screenshot |
| `test` | Revision, fixtures and interactions → assertions, emitted actions and errors |
| `publish` | Validated revision, expected published base and message → active revision |
| `history`, `restore` | List revisions or reactivate a compatible earlier source revision |

### Draft → publish → restore

All edits go to a persistent draft. Users keep the last published application. Preview and tests use isolated data, mock capacity calls and captured events. A preview click on “Reserve” must produce a recorded test action with zero real reservations.

Validate the exact candidate, including imports, types, view mounting and declared tests. A subsequent edit invalidates that candidate's check result. A failure returns diagnostics with path, location and reason. A stale base produces a conflict. Retain the draft for repair.

Publish source, menu, queries, commands and observation registrations together. Swap active revision only after successful preparation. Retire old subscriptions and reject obsolete actions whose meaning changed. Preserve compatible observation baselines and initialize changed definitions explicitly. A restore applies the same checks to older code.

Data, chat, pending events and completed external operations have independent histories. Restoring source preserves them. Block incompatible activation until a migration or compatible version exists. A human editing a form during publication should retain the draft input or receive an explicit choice before remounting.

## 5. Agent-written interface

ArrowJS and TypeScript are the authoring surface. The host provides imports, type declarations, a default theme and a sandbox. The agent can compose standard controls, write custom reactive templates and share code across files. The host handles module resolution and mounting. No per-workspace frontend project is required.

**Proposed** standard imports are `app` for the workspace SDK, `ui` for reusable controls and `@arrow-js/core` for custom rendering. Provide the agent with concise working examples and type diagnostics.

```ts
import { db, commands } from "app"
import { Table, Button, Badge } from "ui"

export default () => Table({
    source: db.changes.orderBy(change => change.position),
    columns: {
        title: "Change",
        status: change => Badge(change.status),
        actions: change => [
            Button("Investigate", () =>
                commands.investigate({ changeId: change.id }))
        ]
    }
})
```

Start with layouts, tables, lists, forms, buttons, status indicators and details. Schema-aware defaults should make `Table(db.contacts)` useful immediately. Add charts, timelines, boards, Markdown, code, diffs and specialized capacity components as applications demand them.

Local state includes open drawers, filters and highlighted rows. Persistent data holds meaningful shared records. Runtime state holds connection and job status. A selection communicates intent only when the author binds it to a command.

## 6. Data model and reactivity

The agent defines collections at runtime. A declaration supplies field types, optionality, enumerations and references. Derive validation and TypeScript declarations from one definition. Expose data discovery, reads, batch writes and migration diagnostics to the agent.

```ts
defineCollection("changes", {
    title: "string",
    position: "number",
    status: ["pending", "running", "blocked", "done"],
    commit: "string?"
})
defineCollection("reviews", {
    changeId: { ref: "changes" },
    passed: "boolean",
    summary: "string"
})
```

**Proposed portable representation.** Store JSON-compatible documents keyed by workspace, collection and record ID, with a record revision. Keep schema versions separately. Use stable string IDs and a documented UTC date encoding. A fixed physical record store allows new logical collections without creating physical tables. Validate batches before commit. Reject stale conflicting edits and return enough information to retry. Require migration plans for incompatible changes.

The agent can use `list_collections`, `describe_collection`, `read_data` and `write_data` for simple operations. PTC and generated modules use a typed API over the same store. Keep queries pure. The initial candidate is `@linq.ts/core` over in-memory collections. Evaluate the array provider first. SQL translation, AST parsing and entity tracking can wait for measured need.

### Reactive bridge

1. A mounted view requests a snapshot and revision for the data it uses.
2. The runtime validates and commits writes from any authorized source.
3. It sends ordered changes to subscribed replicas. The sandbox applies them to local reactive objects and the UI updates.
4. Reject stale patches, detect sequence gaps and request a new snapshot on gaps or reconnect. Unsubscribe on unmount.

A local runtime can use messages between execution contexts. A remote host can use HTTP for requests and SSE or WebSocket for updates. Both expose the same SDK. Never assume a live JavaScript proxy crosses a sandbox boundary.

## 7. Commands, events and observations

### Human intent

A command can update data, invoke a capacity, emit an event or combine these. The application defines the human meaning of each control. Direct local operations can complete while the agent is busy. A command addressed to the agent arrives as a structured event and follows its delivery policy. Ordinary browsing stays local.

```ts
export default command(async ({ changeId }: { changeId: string }) => {
    await agent.emit("investigate", { changeId })
})
```

The same command may back a button, a selection or a console invocation. The host supplies the authenticated source and operation ID. The UI distinguishes accepted, waiting, completed and failed actions. A direct stop operation targets the capacity's job ID immediately. Its outcome may also be reported to the conversation.

### Mailbox

**Proposed event envelope and policy**

```ts
interface AgentEvent<T> {
    id: string
    sequence: number
    timestamp: string
    source: "human" | "data" | "capacity" | "system"
    name: string
    payload: T
    correlationId?: string
}

interface DeliveryPolicy {
    trigger?: boolean
    throttleMs?: number
    debounceMs?: number
    maxWaitMs?: number
    aggregation?: "all" | "latest" | "diff" | "count" | "snapshot" | "flag"
}
```

Store events in order. Preserve distinct human commands by default. Deduplicate transport retries by event ID. A throttle controls wakeups, independently of aggregation. Debounce waits for quiet. A maximum wait bounds postponement during continuous activity.

| Situation | Required behavior |
|---|---|
| Passive event | Include it with the next inference, including after a tool call |
| Active event while idle | Schedule an inference even without a chat message |
| Active event during inference | Accumulate it for the next request |
| Several triggers become due | Coalesce into one request with the relevant events |
| Agent paused | Retain events and defer automatic wakeups until resumed |
| Inference fails | Keep undelivered observations and commands available for retry |

At request assembly, capture a sequence boundary and observation results. Include a compact context block identifying the reason for the turn and relevant changes. Persist the response and advance delivery cursors only through the captured boundary. Events arriving during inference remain pending. Acknowledging delivery means the model received the event. Completion of requested work is tracked separately.

### Named observations

```ts
listen({
    name: "blockedChanges",
    query: () => db.changes.where(change => change.status === "blocked"),
    mode: "diff",
    trigger: true,
    throttleMs: 5000
})
```

A listener is executable TypeScript in a workspace module. Conventional tool calls can refer to its name. Reuse the same query in a view and an observation.

- Evaluate once to establish a baseline and record collection dependencies. A new baseline is silent by default.
- Maintain a reverse index from collections to dependent observations. Committed writes mark affected listeners dirty. Multiple writes may share one dirty flag and latest revision.
- Evaluate passive dirty listeners just before inference. Schedule active dirty listeners when their delivery policy permits. Refresh dynamically discovered dependencies on each evaluation.
- Compare materialized results by stable keys and values. Suppress empty changes. A record leaving a query means it stopped matching. Its new status requires separate evidence.
- Keep the last delivered baseline distinct from the last evaluated result. Preserve later invalidations that arrive during evaluation or inference.
- Use net diff for additions, removals and modifications, snapshot for the full changed result, count for totals and flag for invalidation. Every-transition delivery requires a retained event log or evaluation at each relevant commit.
- Subscribe to capacity events where available. Poll only external sources that need it, on an explicit schedule. Bring results into observable data. Time-dependent queries require an explicit clock or scheduled event.

Idle internal listeners consume no periodic query executions. A data-change-only turn uses the existing instructions and the delivered changes. Limit repeated self-triggering through correlation IDs, no-op suppression and a configurable automatic-turn budget.

## 8. Tools and programmatic tool calling

Expose simple operations through model tool calls and compose them in sandboxed TypeScript through PTC. Both paths use the same validated dispatcher. Generated UI and background handlers use applicable subsets. Return structured results and actionable errors.

```ts
const sessions = await capacities.kilo.listSessions()
await db.sessions.upsertMany(sessions)
return { imported: sessions.length }
```

This example assumes an installed adapter and compatible schema. The model receives the summary. Detailed records remain available to queries. PTC supports conditional work, bulk edits, checks and tests without an inference per call.

**Proposed safeguards.** Apply time, output and operation limits. Record tool results and correlation IDs. Local batch writes can be atomic. External effects can complete before later steps fail. Use operation IDs where supported and reconcile unknown outcomes before retrying reservations, launches or other consequential actions.

## 9. Capacities

A capacity describes what the workspace can do outside itself. MCP is the preferred initial integration route. Other adapters can use HTTP APIs, local bridges or native browser integrations. Examples include Kilo session management, flight search and booking, browser control, real filesystem access and terminal execution.

```ts
interface Capacity {
    name: string
    description: string
    tools: Operation[]
    events?: EventDefinition[]
    skills?: SkillDefinition[]
    components?: ComponentDefinition[]
    settings?: JSONSchema
    types?: string
}

interface Operation {
    name: string
    description: string
    input: JSONSchema
    output?: JSONSchema
    availableTo: ("agent" | "ptc" | "ui" | "handler")[]
    confirmation: "always" | "never" | "policy"
}
```

These are proposed metadata contracts. The adapter implements discovery, invocation and optional event subscription. The registry exposes `list_capacities`, `describe_capacity` and `describe_tool`. Load detailed schemas as needed. Derive TypeScript declarations where possible.

The host binds credentials and enforces grants per operation and caller. A package declares requested access. The host determines effective access. A command called by a view retains its caller's restrictions. Preview uses fixtures. Confirmation presents the exact operation and arguments. Disabling a capacity withdraws calls and subscriptions, updates skill availability and leaves affected views able to explain missing dependencies.

A Kilo adapter could expose list, launch, inspect, message and stop operations. It owns external session identities and lifecycle. Its actual API coverage needs verification. A flight adapter could expose search, quote and reserve operations. The core understands neither domain.

## 10. Instructions and skills

Keep permanent instructions concise. Include the conversational role, event delivery conventions, workspace boundaries and available discovery tools. Load development, data, PTC and capacity procedures as relevant.

| Origin | Examples |
|---|---|
| Built-in | ArrowJS authoring, publishing, data access, event policies |
| Capacity-provided | Managing external sessions, evaluating a flight quote |
| User-provided | Existing Markdown procedures and review preferences |
| Agent-created | Reusable procedures learned or refined during the job |

A skill has a name, description, Markdown instructions, optional dependencies, examples, templates and scripts. Expose names and descriptions first, then `skills.read(name)` and resource reads. Namespace conflicting names by origin. Report missing dependencies and dependency cycles. Skill installation does not confer access to a capacity.

```markdown
---
name: implement-openspec
description: Implement and review one change using the configured procedure.
requires:
  capacities: [kilo]
  skills: [kilo-session-management]
---

Follow the project's implementation procedure. Preserve review findings
and escalate repeated failures according to the project's retry rules.
```

Skills explain how to act. Commands provide entry points. Capacities perform external work. Observations tell the agent what changed.

## 11. End-to-end acceptance scenarios

### Sequential software work

Provide the user's Markdown procedure, an ordered list of 20 changes and a suitable external capacity. The coordinator builds a queue and a detail view. Each change records position, status, attempts, implementation and review session IDs, transcript references, failed review count, findings, blocker and verified commit reference on success. Keep large artifacts outside inference context until requested.

Run one change at a time. Follow the supplied review and retry rules, including revisiting specifications when work loops. Preserve one verified commit per successful change for this workflow. Human review can remain pending while execution advances. When a blocker affects later work, pause at that dependency. Advance past a blocker only where the procedure permits it.

After two hours the user can inspect completed work, identify repeated failures, open evidence and request another pass using the exact change and result revision. Stopping an external reviewer targets its recorded session even while the coordinator is inferring. On restart, reconcile existing sessions and commits before launching more work.

### Travel planning

With a travel capacity the agent creates traveler, availability and option records, a calendar and a comparison view. Sorting stays local. A command changing an arrival constraint can update data and notify the agent. A search may execute directly. Reservation follows the configured confirmation policy. The same host runs this scenario without software-specific controls or new host code.

### Runtime checks

| Test | Expected outcome |
|---|---|
| Break an import in a draft | Current interface works, diagnostics point to the draft |
| Preview a consequential button | Capture the intended action with zero external effects |
| Publish related changes together | Menu, views, commands and listeners switch consistently |
| Restore old code after adding records | Data survives, incompatible schemas block activation |
| Write to an unrelated collection | Unaffected observations stay clean |
| Add and remove a match between inferences | Net diff is empty, event history can preserve both transitions |
| Deliver ten updates during a throttle window | One scheduled wakeup with the configured aggregation |
| Submit two human commands while inferring | Both survive in order and appear in a later request |
| Disconnect during an external launch | Reconcile the operation before retrying |
| Crash a view | Console and recovery remain usable |

## 12. Technology choices and open decisions

| Area | Direction | Remaining decision |
|---|---|---|
| Generated UI | ArrowJS and TypeScript | Verify sandbox module loading, host-to-view updates and remount behavior |
| Host shell | Svelte 5 and Vite proposed | Keep host implementation independent of generated modules |
| Persistence | Portable schema and collection API | Compare IndexedDB with Dexie, SQLite WASM with OPFS and server SQLite |
| Querying | Evaluate linq.ts array provider | Verify dependency tracking, materialization costs and sandbox compatibility |
| Provider | OpenRouter or compatible adapter | Select credentials, tool discovery and context limits |
| Execution | One conversation, external subagents | Choose browser-only prototype or persistent coordinator for unattended use |
| Publication | Draft, publish, restore | Define migration tooling and form-state preservation |
| Reuse | Optional workspace templates | Export source, skills and required capacity manifests separately from private data and credentials |

**Proposed first implementation test.** Begin with the permanent console, virtual TypeScript files, one reactive collection, preview and atomic publication. Have the agent invent a view and a command that sends it an event. Revise the view while it is in use, then deliberately fail a publication. Add one external capacity and demonstrate a direct action and a throttled observation. Repeat with a second domain before expanding the component library.
