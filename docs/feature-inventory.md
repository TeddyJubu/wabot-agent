# wabot-agent feature inventory

Reviewed `main` at `ab02d6d24ebca19dad76ada5c7deace84739b559`. This is a source inventory. Features documented only are called out separately.

## Operator workspace

- Dashboard home with setup checklist, daily digest, provider and WhatsApp health, status popovers, search/command palette, activity and shortcuts.
- Insights with run and tool activity, time/provider/agent filters, inbox, cost/usage breakdowns, and an overview of integration health.
- Knowledge page with shared instructions, agent notes, per-contact facts, and a rich-text editor.
- Agents panel with CRUD, enable/disable, model and prompt overrides, tool and skill assignment, isolated test runs, and seeded orchestrator, inboxer, comms, scraper, scheduler, and memory keeper roles.
- Capabilities and tools catalog with tool metadata, enable/disable, and test invocation. Local skills can be read, imported, installed from the registry, and removed. Includes WhatsApp operations, scheduler, memory, web research, and customer-support/sales playbooks.
- Provider configuration for OpenAI, OpenRouter, Ollama and Ollama Cloud, and Codex session/device login. Model routing per role, fallback, setup tests, secret masking, persisted overrides, assistant policy, and wabot configuration.
- Operator password or token login, session cookie, header authentication, optional Clerk UI and Cloudflare Access.

## WhatsApp

- wabot linked-device health, QR pairing page, QR rotation events, pairing restart and disconnect.
- Authenticated inbound, receipt, presence, history-sync summary, and history batch webhooks. Per-thread processing, duplicate suppression, backfill without replies, typing indicator, outbound progress acknowledgements, and owner-specific routing/whispers.
- Text, image, file, document, audio, and video sends. Reactions, edits, revocations, read receipts, typing, mute, archive, and pin. Recipient normalization, owner/allowlist/allow-all policies, and dry run.
- Inbound inbox and recent-message retrieval, contact lookup, user info and profile pictures, media download and URL import, attachment type detection, PDF extraction and OCR, image input, voice transcription, and video processing.
- Groups list, view, create, update name/topic/announce/locked status, join, leave, invite/revoke link, add/remove/promote/demote participants, and group pictures.
- Reminders with due times, list/cancel, scheduled delivery, and tracked outbound conversations. Research jobs can report progress and deliver results in WhatsApp.

## Agent runtime and integrations

- Operator/inbound context, delegated specialist routing, guarded tools, per-chat session history, token/turn limits, summary compaction, and output sanitization.
- SQLite inbox, contact facts, agent notes, reminders, outbound tasks, research jobs, usage and run audit records, migrations and seed data. Optional Mem0 semantic recall/auto-capture with per-person scoping.
- Web and image search, URL fetch and preview, and optional Firecrawl web-agent job start/status/list/cancel.
- MCP server CRUD, registry browsing, enable/disable and connection tests. Supports stdio and remote MCP. Composio supports key setup, app discovery, OAuth connections, disconnect, and delegated app tools.
- Structured UI envelopes for tool results such as inbox messages, memory, pairing QR, send confirmation, user profiles and wabot health.

## Operations

- Health/readiness, SSE event feed, redacted event logging and usage metrics. Offline model and development fixtures, verification scripts, tests and eval harness.
- Local setup, release packaging/install, VPS bootstrap/deploy, systemd, optional Cloudflare Tunnel, processing-tool install and production hygiene checks.
- The README lists `/api/chat` and `/api/chat/stream`. Those routes are not registered in the reviewed checkout. Parts of the prior chat UI remain in supporting components and design notes.
