# Contributing to the Blood rewrite

Use Blood 0.0.28 and install the pinned OpenUI adapter dependencies with `npm ci --prefix integrations --ignore-scripts`. Run `blood check`, `blood test`, `blood lint`, and the smoke suite from the repository root. See the [README](README.md) for the build and smoke commands.

Keep application logic and policy checks in Blood. The Node adapter is limited to the upstream OpenWA SDK, QR encoding, and HTTP transport. Live WhatsApp tests should use a controlled recipient and keep the default dry-run policy until the target is verified.
