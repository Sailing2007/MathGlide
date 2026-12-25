# MathGlide maintenance

Use this repository as the only source of truth. Read CONTRIBUTING.md and docs/MAINTENANCE.zh-CN.md. Keep the extension identity zhengze.mathglide and existing ultraSnips configuration keys stable.

Keep parsing independent of VS Code. Prefer composing existing forms and adding searchable synonyms over adding aliases. Update English and Chinese guidance for user-facing changes. Cover new behavior with focused regression cases. Keep user content, machine paths, logs, dependencies and VSIX files out of Git.

Run npm run verify before delivery. For input changes run the relevant isolated editor tests. For local trials use npm run dev:install when requested. Never publish a Marketplace update or push to GitHub without authorization for that operation. Keep credentials outside this repository.
