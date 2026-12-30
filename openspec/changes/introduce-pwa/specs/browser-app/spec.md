# Spec Delta

## Purpose

Provide an installable browser entry point for the first complete GuiGE conversation.

## ADDED Requirements

### Requirement: Browser startup
The app SHALL launch the shared shell with a single in-process mock conversation, visibly identify demo mode and disclose session-only history.

#### Scenario: First conversation
- **WHEN** a user submits text without configuring any credentials
- **THEN** a streamed mock response appears in the console without a provider network call

#### Scenario: Panel lifecycle
- **WHEN** the console is hidden and reopened during generation
- **THEN** the same reply continues without duplication

### Requirement: Installed launch
The production app SHALL supply standalone launch metadata, local icons and a cache limited to static application assets.

#### Scenario: Offline restart
- **WHEN** the app reloads offline after successful asset caching
- **THEN** the shell and mock chat start in a fresh session without cached messages
