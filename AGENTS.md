# MathGlide maintenance

Use this repository as the only source of truth. Read CONTRIBUTING.md and docs/MAINTENANCE.zh-CN.md. Keep the extension identity zhengze.mathglide and existing ultraSnips configuration keys stable.

Keep parsing independent of VS Code. Prefer composing existing forms and adding searchable synonyms over adding aliases. Update English and Chinese guidance for user-facing changes. Cover new behavior with focused regression cases. Keep user content, machine paths, logs, dependencies and VSIX files out of Git.

Run npm run verify before delivery. For input changes run the relevant isolated editor tests. For local trials use npm run dev:install when requested. Never publish a Marketplace update or push to GitHub without authorization for that operation. Keep credentials outside this repository.

## Owner's day-to-day workflow

For maintainer-requested development on the owner's Mac in the official Sailing2007/MathGlide checkout, follow the standing preference to keep the local install and public main current. Review the diff and outgoing commits, bump the patch once for each new installed build, commit only the intended files and run npm run dev:sync. Verify the installed version, Current/mathglide.vsix and remote HEAD. Respect any narrower request. No automatic background pushes, trial histories or scheduled publishing.

Only publish to Marketplace on explicit release instruction. Use the existing Current/mathglide.vsix after checking it matches the installed version and is newer than Marketplace. Do not rebuild it for release.
