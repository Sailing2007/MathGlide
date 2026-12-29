# Contributing to MathGlide

English and Chinese issues and pull requests are welcome. For an input bug, share a minimal formula, file type, keystrokes, expected output and actual cursor position. Mark the cursor with `|`. Include VS Code and MathGlide versions, OS and relevant editing extensions. Remove private notes and credentials before sharing examples.

## Local setup

Use Node.js 24 and npm. Run `npm ci --ignore-scripts`, then `npm run verify`. This runs unit tests, bilingual discovery checks, type checking, lint, bundling and a VSIX contents audit. Open this folder in VS Code and press F5 with the included launch configuration to try the current build. Disable duplicate input extensions in the test window.

## Where changes belong

| Path | Responsibility |
| --- | --- |
| `src/main.cjs` | Select one engine at activation. Reforge is the default |
| `src/reforge/` | Current controller, plans, transactions and status bar |
| `scripts/reforge/` | Reforge unit tests, full writing paths and keyboard trials |
| `src/extension.ts` | Classic compatibility controller |
| `src/core/` | Parsing, matching, ranking, formatting and navigation |
| `src/editor/` | VS Code UI, selection handling, parameter hints and search |
| `src/snippets/` | Built-in vocabulary, search terms, parameter forms and translations |
| `src/upstream/` | Adapted upstream material and license |
| `src/test/` | Unit tests and editor integration tests |
| `scripts/` | Build checks, search fixtures, isolated VSIX smoke tests |
| `docs/` | Shortcut reference and [maintenance guide](docs/MAINTENANCE.zh-CN.md) |

Keep one primary spelling per concept. Add alternate names to search terms. For a new form, test Tab, Shift+Tab, nesting and ordinary text. Keep examples in both guides accurate. Avoid unrelated formatting changes and generated files.

For macOS editor tests, install desktop VS Code and its `code` CLI, then run `npm run release:local`. This builds a package and runs isolated editor and Restricted Mode tests. It does not publish.

## 中文

欢迎用中文提交 Issue 和 PR。请给出最短可复现的公式、按键顺序、预期和实际结果，用 `|` 标出光标，并说明系统、版本和相关扩展。请勿上传私人笔记或令牌。引擎规则放在 `src/core/`，词库和同义词放在 `src/snippets/`。提交前运行 `npm run verify`。

## Desktop verification

Use `npm run release:local` on macOS with the desktop VS Code CLI available. This builds the VSIX and tests the default controller in trusted and restricted windows. Use `npm run test:classic` to check the fallback controller. The existing `npm test` suites use an isolated Classic profile.

With the package still in the repository root, run `node scripts/reforge/desktop.cjs library continuation stress regression`. The driver uses throwaway profiles and Chromium keyboard events in desktop VS Code. The stress runs include extremely short intervals and report failed paths. The optional modes `md`, `daily`, `vim`, `combined` and `lint` use installed companion extensions. Keep generated results local. Unit tests and keyboard trials measure different things.
