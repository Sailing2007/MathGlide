# Contributing to MathGlide

## Report a typing issue

Open an [issue](https://github.com/Sailing2007/MathGlide/issues/new) with a minimal example. Mark the cursor with `|` and include the expected position after the last key.

```text
File       Markdown
Before     $q+x_i|$
Keys       Ctrl+/  y+1  Tab  +z  Right  .
Expected   $q+\frac{x_i}{y+1}+z$.|
Actual     $q+x_iy+1+z$.|
```

Include the MathGlide and VS Code versions, OS and keyboard layout. Mention any input method or keybinding extension involved. For intermittent failures, note whether pausing between keys changes the result. Replace private text with a small example.

## Run locally

Use Node.js 24 and desktop VS Code. Run these commands in your checkout.

```sh
npm ci --ignore-scripts
npm run compile
```

Press **F5** to open the Extension Development Host. Try the example from the [README](README.md) in a new Markdown file.

## Where to make a change

| Area | Implementation | Test |
| --- | --- | --- |
| Input, navigation and editing | [Controller](src/reforge/extension.cjs), [actions](src/reforge/actions.cjs), [transactions](src/reforge/transaction.cjs) | [Unit cases](scripts/reforge/core.test.cjs), [writing scenarios](scripts/reforge/cases.json) |
| Snippets, parameters and lookup | [Library](src/reforge/library.cjs), [definitions](src/snippets/), [parser](src/core/) | [Parser tests](src/test/unit/), [search cases](scripts/fixtures/discovery.txt) |
| VS Code integration | [Manifest](package.json), [editor adapters](src/editor/) | [Installed VSIX](scripts/reforge/smoke.cjs), [workbench input](scripts/reforge/keyboard.cjs) |

Start with a failing example. Check what happens when the user keeps typing, cancels or undoes the edit. For a new shorthand, include a nearby case that must remain literal.

## Build a VSIX

After installing dependencies, run `npm run verify`. This runs unit tests, search checks, type checking, lint and package verification. In the Command Palette, choose **Extensions: Install from VSIX...** and select `mathglide-<version>.vsix` from the project root.

For input changes, macOS contributors with VS Code and its `code` command can also run the installed-package checks in disposable profiles.

```sh
npm run release:local
node scripts/reforge/desktop.cjs catalog aligned layouts regression continuation stress spacing
```

`catalog` compares math codes with the installed expansion command inside an unfinished alignment. `aligned` types a complete derivation and checks field navigation, undo and status bar hints. `layouts` checks nested environments and re-entry after snippet mode ends. These checks open VS Code windows. Keep the test window focused. The keyboard driver simulates workbench events, so include any observations from a physical keyboard or IME in your pull request.

## Submit a pull request

Keep the change focused. Include the input sequence, the resulting LaTeX and the checks you ran. Update both READMEs and the English and Simplified Chinese command labels when the interaction changes. Leave generated packages and test output out of the commit.
