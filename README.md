# Wabot Studio

Wabot Studio is a Blood control plane for the [wabot WhatsApp daemon](https://github.com/TeddyJubu/wabot). It generates message layouts using the [OpenWA OpenUI SDK](https://github.com/open-wa/wa-automate-nodejs/blob/master/packages/plugin-sdk/src/openui.ts). The dashboard renders the validated layout, provides its OpenUI source, and feeds supported button, list, and form selections back into the agent.

The [feature inventory](docs/feature-inventory.md) records the source review of the Python/React application on `main`. See [rewrite coverage](docs/rewrite-coverage.md) for what this branch implements and what remains.

## Run locally

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28), Clang 16+, Node.js 22+, and SQLite 3.38+ with the CLI installed. Run these commands from the repository root.

```sh
npm ci --prefix integrations --ignore-scripts
blood build -o wabot
WABOT_AGENT_LOCAL_DEMO=true ./wabot
```

Open `http://127.0.0.1:8787/`. Try a feedback survey, sample booking, choice list, buttons, receipt, or text prompt. Offline mode uses deterministic examples. SQLite persists generated runs, usage, inbox entries, reminders, operator sessions, and workspace records.

## Purpose-built Studio components

Use a prompt starter in **Compose**, or describe the information you want to display. In live mode the model chooses the component from the OpenUI catalog. Offline mode uses labeled examples.

- **Order timeline** shows shipping or service milestones with explicit states.
- **Comparison table** aligns shared criteria across two or three options.
- **Checklist** lets readers tick off tasks and see their progress in the preview.
- **FAQ** presents questions with expandable answers.
- **Support ticket** shows a case reference, current status, and next step.
- **Appointment picker** submits a preferred time back into the conversation.

The new cards render in Studio and send a validated text summary through wabot. Checklist changes are local to the preview, and selecting a time records a preference in the conversation. Pairing and delivery still use the configured wabot daemon.

## Connect a provider and WhatsApp

Copy `.env.example` to `.env` and configure the operator credential, provider, and wabot settings. A shell can load this file as trusted local configuration.

```sh
set -a
. ./.env
set +a
./wabot
```

Provider choices are `offline`, `openai`, `openrouter`, `ollama`, and `ollama_cloud`. Hosted providers require their respective API keys. Provider requests use Chat Completions and are given the OpenWA component catalog as the system prompt. The selected agent profile can override its instructions and model.

The server listens on loopback. Keep the wabot daemon loopback-only as well. If the dashboard is served behind an HTTPS reverse proxy, use a configured operator credential, turn off local demo mode, and set `WABOT_AGENT_SECURE_COOKIE=true`. The app serves the operator pages and JSON API from one origin. Set a separate `WABOT_INBOUND_TOKEN` for the daemon webhooks. The webhook paths are `/whatsapp/inbound`, `/whatsapp/receipt`, `/whatsapp/presence`, `/whatsapp/history-sync`, and `/whatsapp/history`.

The default `dry_run` policy does not submit messages to the daemon. `owner` checks the configured owner JIDs, `allowlist` accepts owner or allowed JIDs, and `allow_all` accepts any valid JID. Configure JIDs as a comma-separated list. Bare or plus-prefixed phone numbers also match phone-number JIDs. Leave automatic direct-message replies off until the policy and upstream have been verified. Forms, booking cards, buttons, and choice lists have interactive previews, while this wabot daemon's send API supports text and text receipts through the rewrite.

Data defaults to `data/blood.sqlite3`, an independent database. If you set an absolute path, create its parent directory and restrict it to the service account. Run one instance per database. Reminders are claimed before sending. A reminder left in `sending` after an interrupted request requires reconciliation with WhatsApp before creating another one.

The Research view connects to an optional Firecrawl web-agent sidecar at `WABOT_AGENT_WEB_AGENT_URL`.

The [systemd example](deploy/wabot-agent.service) runs from `/opt/wabot-agent` with configuration from `.env`. Set `WABOT_AGENT_DB_PATH=/var/lib/wabot-agent/blood.sqlite3` in that file.

## Verify

```sh
blood check
blood test
blood lint
blood build --dev -o wabot
python3 tests/smoke.py
```

The smoke suite starts the Blood executable with temporary databases and uses loopback mocks for the model and WhatsApp daemon. It exercises login, OpenUI generation and form selection, database writes, pairing, send policy, webhooks, reminders, and usage. No credentials or paired device are required.
