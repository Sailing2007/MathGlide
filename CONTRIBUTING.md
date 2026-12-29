# Contributing to MathGlide

Use Node.js 24 and run `npm ci --ignore-scripts`. Press F5 to launch the extension in a development host. Use `npm run compile` for type checking, lint and a development bundle.

- [Input controller](src/reforge/extension.cjs) handles VS Code commands and document state.
- [Structure operations](src/reforge/actions.cjs) and [transactions](src/reforge/transaction.cjs) plan and commit edits.
- [Shared parsing](src/core/), [snippet definitions](src/snippets/) and [editor adapters](src/editor/) support the [library](src/reforge/library.cjs).
- [Writing scenarios](scripts/reforge/cases.json) check intermediate source and cursor positions. Include cancellation, undo, continued typing and literal input when reporting a bug.

Run `npm run verify` for unit tests, search checks and VSIX verification. On macOS with VS Code and its `code` command, `npm run release:local` also runs isolated installation and workspace trust checks. Test the resulting VSIX with `node scripts/reforge/desktop.cjs regression continuation stress`. These tests open temporary VS Code windows and use simulated workbench keystrokes.

Install the tested VSIX via **Extensions: Install from VSIX**. Save your work and reload the window. Keep generated packages, private notes and test output out of Git. See the [maintenance guide](docs/MAINTENANCE.zh-CN.md) for the maintainer workflow.
