# Blood rewrite coverage

## Implemented

- Blood HTTP control plane, loopback listener, operator login and sessions, token API authentication, health and readiness, and an event snapshot SSE endpoint.
- Live OpenAI-compatible provider generation and offline examples. Validated OpenUI text, receipts, booking cards, buttons, lists, and forms. The dashboard renders all six and round-trips reply, list, and form selections. Text and receipts send through wabot under the configured policy.
- WhatsApp health, rotating QR display, inbound webhook deduplication, history backfill, receipt and presence event intake, and opt-in text responses to direct messages.
- Group listing, creation, details, settings, membership changes, join/leave, and invite management in the dashboard, plus an API for picture removal. WhatsApp tools expose contact lookup, user profiles, reactions, edits, revocations, reads, typing, mute, archive, pin, and outbound image, document, audio, and video uploads up to 720 KB.
- Persistent agent profiles with model and instruction overrides, shared instructions, workspace notes and per-contact facts, session context, inbox, run history, token totals, event activity, and durable reminders with cancellation and send-policy checks.
- Optional web-agent research jobs with persistent results and pending-job cancellation.
- Standalone build, extended smoke checks, and a systemd unit example.

## Remaining parity work

- Live WhatsApp delivery and reply correlation for interactive OpenUI types. The existing wabot daemon provides text and media endpoints and has no corresponding interactive send endpoint.
- Larger outbound media, profile and group picture workflows, pairing restart/disconnect, and rich handling of inbound picture, PDF, voice and video.
- Multi-agent delegation, owner whispers and progress messages, tool/skill assignment and runtime execution, external adapters (Mem0, Composio, MCP), and Codex device login.
- Semantic memory, context summarization, advanced routing and provider setup tests, pricing and filtered metrics.
- Dashboard setup checklist and shortcuts, Clerk/Cloudflare Access integration, and the previous release, automated VPS, and data migration tooling.

The original source remains available on `main`. This branch uses its own SQLite schema and does not migrate the old database.
