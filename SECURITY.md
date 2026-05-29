# Security Policy

## Supported Versions

Only the latest minor release receives security fixes during the alpha phase.

| Version | Supported |
|---------|-----------|
| 0.1.x   | ✅        |

## Reporting a Vulnerability

If you discover a security vulnerability in Claudia, please report it privately
by emailing:

**aman.boora@alfastack.in**

Please include:

- A clear description of the issue
- Steps to reproduce (proof-of-concept welcomed)
- The version of Claudia and your distro
- Your assessment of impact

You can expect an initial response within **5 business days**. Please do not
file public GitHub issues for security problems until a fix is released.

## Scope

Claudia is an Electron wrapper around the `claude` CLI. In-scope:

- Electron / IPC / preload exposure
- Renderer-side injection (HTML, Markdown, code blocks)
- Local file handling and session storage
- Spawn / argument injection of the `claude` CLI

Out of scope:

- Issues in the underlying `claude` CLI — report those to Anthropic
- Issues in upstream dependencies (Electron, marked, highlight.js) that are not
  amplified by Claudia
