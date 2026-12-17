## Avara UI

This project uses Avara UI (`@avara-ui`), a free shadcn registry of animated React components and website sections.

- Install with `npx shadcn@latest add @avara-ui/<name> --yes`. `@avara-ui` is in shadcn's registry directory, so no setup is needed; only if the CLI says "Unknown registry", run `npx shadcn@latest registry add @avara-ui=https://avaraui.com/r/{name}.json` once.
- Find components in https://avaraui.com/agent/components.json (or https://avaraui.com/llms.txt). Read an item's Markdown for its props before writing code against it.
- Follow the workflow in https://avaraui.com/skills/avara-ui/SKILL.md: plan, decide, install, read, adapt, check.
- Ask before you pick. An index entry with `choose: true` has several designs of one section (for example the hero). If the user has not named one, ask which they want, with each option's live link, before installing. If they say to choose, pick from `bestFor` / `avoidIf` and say why. Use your client's click-to-pick question tool if it has one, so the user answers by clicking, not typing. Never pick a variant on your own. See https://avaraui.com/skills/avara-ui/variants.md.
- Style with theme tokens only. Install the GSAP or the Motion build of a component, never both.
