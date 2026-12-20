# pi-hide-prompt-sections

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Pi Extension](https://img.shields.io/badge/Pi-Extension-green.svg)](https://pi.dev)

A Pi Coding Agent extension that lets you **hide auto-injected system prompt sections** — `model` and `cwd` by default — because Pi has no built-in setting for it.

[中文文档 (Chinese Documentation)](README_zh.md)

---

## The problem

When Pi builds the system prompt, `buildSystemPromptSections()` unconditionally appends some XML sections, and there is **no setting, CLI flag, or environment variable** to turn them off:

```xml
<model>
You are powered by the model <id> (provider: <name>).
</model>
<cwd>
/absolute/path/to/your/working/directory
</cwd>
```

That is a problem when you:

- **Don't want to leak local paths.** Every request sends your absolute working-directory path to the model provider. In sandboxes, containers, or CI this can expose usernames, repo layouts, or mount points.
- **Ship your own system prompt.** `SYSTEM.md` / `--system-prompt` only replace the preamble — the `<model>` and `<cwd>` sections are still appended, which is redundant and can contradict your own instructions.
- **Want model-agnostic behaviour.** Some users prefer the model not to be told which model it is (self-identification, benchmark hygiene, or prompt-portability across providers).

There is no supported switch, so this extension adds one.

## Features

- **Configurable sections** — hide any of Pi's generated sections by tag name (`model`, `cwd`, or others), not just a hard-coded pair.
- **Zero conversation noise** — it never inserts a user message or writes to the transcript; it only rewrites the system prompt for the run.
- **No-op when there's nothing to do** — if a section is absent (older Pi, or already stripped) the prompt is left untouched.
- **Safe parsing** — section names are validated against Pi's tag rules, so config values can't inject regex.
- **Works everywhere Pi loads extensions** — TUI, RPC, subagents (profiles with `load_extensions: true`).

## Install

```bash
pi install git:github.com/ptbsare/pi-hide-prompt-sections.git
```

Or try it for a single run:

```bash
pi -e git:github.com/ptbsare/pi-hide-prompt-sections.git
```

> `<model>` was introduced in Pi `1.9.1`; on older versions only `<cwd>` exists and only that section is removed.

## Configuration

Defaults to hiding `model` and `cwd`. Nothing is required to get that behaviour.

Customise in `~/.pi/agent/settings.json` (or project `.pi/settings.json`):

```json
{
  "pi-hide-prompt-sections": {
    "sections": ["model", "cwd"]
  }
}
```

| Value | Effect |
|---|---|
| key absent | hide `["model", "cwd"]` |
| `{ "sections": ["cwd"] }` | hide only `<cwd>` |
| `"model"` or `["model"]` | shorthand for a single section |
| `{ "enabled": false }` / `false` | hide nothing (disable the extension) |

Environment variable wins over settings and is handy for containers and one-off runs:

```bash
PI_HIDE_PROMPT_SECTIONS="model,cwd" pi
PI_HIDE_PROMPT_SECTIONS="none"     pi   # disable
```

Set `PI_HIDE_PROMPT_SECTIONS_DEBUG=1` to log each strip to stderr.

## How it works

Pi exposes a `before_agent_start` hook whose return value can replace the system prompt for the turn. The extension reads the current prompt, removes the configured `<tag>…</tag>` blocks, and returns the result — Pi's documented "forced prompt" path.

Two consequences worth knowing:

1. **The transcript still records the structured sections.** Pi documents that a forced prompt is projected onto the request while the session keeps its structured sections. So don't judge the result from the session JSONL — check what the model actually receives.
2. **The prompt prefix is stable, so caching still works**, but a forced prompt bypasses Pi's per-section incremental patching. For a prompt that only changes on model switch this is a non-issue.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
