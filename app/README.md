# VN Studio desktop frontend

This directory contains the React/TypeScript user interface and the Tauri desktop application.

The main project overview, architecture, AI-server setup, supported workflows, and current limitations are documented in the [repository README](../README.md).

## Development

Requirements: Node.js 22+, npm, Rust stable, and the platform prerequisites for Tauri 2.

```bash
npm ci
npm run tauri dev
```

Build and lint the frontend:

```bash
npm run build
npm run lint
```

The UI communicates with the separate Python AI service. Its default endpoint is `http://127.0.0.1:8765`; configure an already running local or remote endpoint in the application settings when automatic local server setup is unavailable.
