# token-saver

A Claude Code mod that uses fewer tokens and shows your usage at a glance.

## What it does

Each saver can be switched on or off in the switchboard pane.

- **Usage band:** above the prompt, a Week line and a 5-hour line show how much of each usage window you've used. Yellow appears only when something needs attention: when the week is running ahead of an even pace, or when the 5-hour window passes 75%. When a limit is reached, the band turns red with a countdown to the reset, worked out on your own clock without using any usage. If your PC's clock is behind (a reset further off than its window allows), countdowns are hidden and a Clock line says so.
- **Context watch:** when the conversation passes 250k tokens (150k when your week is ahead of pace), a Context line suggests writing a handover and starting fresh. It is hidden while a limit is reached.
- **Switchboard pane:** the ⚙ button above the prompt, `/switchboard` or `/savings` opens it. It holds usage meters like the band's, the on/off switches in two groups (saving tokens, watching usage) with a line on what each does, and a table of tokens saved this session and across all sessions.
- **Half-size browser screenshots:** screenshots in the built-in browser that don't set their own size are taken at half size, which uses about a quarter of the image tokens. Zooms are left at full size.
- **Subagent model selector:** a helper agent started without a model gets one picked by plain word rules. Simple reading and searching goes to Haiku, risky or deep work stays on your session's model, and everything else goes to Sonnet. It never moves a helper to a stronger model.
- **Effort optimiser:** short, plain questions run at lower effort. It only ever lowers effort, never raises it.
- **Input router:** large documents, logs, data files and read-only connector results (over about 7,500 tokens) are condensed into notes by Haiku. Source code, config, `.md` and `.txt` files, and figures about money are never condensed. A ranged read or the same call again returns the full text, and edits wait until Claude has read the exact text.
- **Bash output tidier:** removes colour codes, progress-bar redraws, npm notices and long runs of repeated lines from command output. Errors are never cut.

Savings figures are estimates of tokens kept out of the conversation.

## Privacy

The mod makes no network requests of its own, runs no programs and reads no files beyond what Claude already reads. The only model call is the input router's, which asks Haiku through your own Claude Code session to condense text Claude was about to read anyway. Your switches and savings totals are stored by Claude Code on your own machine.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install token-saver --marketplace mossypng/token-saver
```

Answer `y` to add the marketplace, then press Enter to choose the scope (user, for every session).

From a shell:

```
claude plugin install token-saver --marketplace mossypng/token-saver
```

In the Claude desktop app, where `/plugin` doesn't run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `mossypng/token-saver`, then **Add plugin**.

## Licence

MIT. See [LICENSE](LICENSE).
