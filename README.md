# token-saver

A Claude Code mod that uses fewer tokens and shows your usage at a glance.

## What it does

Each saver can be switched on or off in the switchboard pane.

- **Usage band:** above the prompt, a Week line and a 5-hour line show how much of each usage window you've used. Yellow appears only when something needs attention: when the week is running ahead of an even pace, or when the 5-hour window passes 75%. When a limit is reached, the band turns red with a countdown to the reset, worked out on your own clock without using any usage. If your PC's clock is behind (a reset further off than its window allows), countdowns are hidden and a Clock line says so.
- **Context watch:** when the conversation passes 150k tokens (100k when your week is ahead of pace), a Context line suggests writing a handover and starting fresh. It is hidden while a limit is reached.
- **Switchboard pane:** the ⚙ button above the prompt, `/switchboard` or `/savings` opens it. It holds usage meters like the band's, the on/off switches in two groups (saving tokens, watching usage) with a line on what each does, and a table of tokens saved this session and across all sessions.
- **Half-size browser screenshots:** screenshots in the built-in browser that don't set their own size are taken at half size, which uses about a quarter of the image tokens. Zooms are left at full size.
- **Subagent model selector:** a helper agent started without a model gets one picked by plain word rules. Simple reading and searching goes to Haiku, risky or deep work stays on your session's model, and everything else goes to Sonnet. It never moves a helper to a stronger model.
- **Effort optimiser:** short, plain questions run at lower effort. It only ever lowers effort, never raises it. A question about pushing, merging, committing, releasing, reverting, safety or risk keeps full effort, however short.
- **Input router:** large documents, logs and read-only connector results (over about 7,500 tokens) are condensed into notes by Haiku. Never condensed: source code, config, `.md` and `.txt` files; spreadsheets and bank exports (`.csv`, `.tsv`, `.xlsx`, `.ofx`, `.qif` and the like); any file whose name speaks of money (statement, bank, budget, tax, invoice and the like); and connector results about money. A ranged read or the same call again returns the full text, and edits wait until Claude has read the exact text. Its savings figure is net: what Haiku cost comes off, and a saving is taken back when Claude reads the full text after all.
- **Shell output tidier:** removes colour codes, progress-bar redraws, npm notices and long runs of repeated lines from Bash and PowerShell output. Errors are never cut.
- **Cache watch, cold-send guard and keepwarm** (from [cache-tax](https://github.com/karanb192/cache-tax) by Karan Bansal, MIT): Claude reuses the conversation it has already read at a much lower price (the prompt cache), but only for an hour after the last message. After that, your next message makes Claude read the whole conversation again at full price.
  - A **Cache** line in the band says when the cache has gone cold and how many tokens your next message would rewrite (from 50k tokens).
  - The **guard** asks before such a message goes out, showing the estimated cost: **Send anyway** or **Don't send**. `/cache-tax` shows the cache state; `/cache-tax guard warn|refuse|limits` changes what the guard does.
  - **Keepwarm:** `/keepwarm 90m` before a break sends a small ping every 50 idle minutes so the cache stays warm; `/keepwarm off` stops it. Pings cost tokens, so the band always shows when keepwarm is running. Auto keepwarm is off by default.
  - Options (Cache display, Auto keepwarm, Ping floor, Headless prompts) are in the plugin's settings.

Savings figures are estimates of tokens kept out of the conversation, in tokens of your session's model.

## Privacy

The mod makes no network requests of its own, runs no programs and reads no files beyond what Claude already reads. It makes two kinds of model call, both through your own Claude Code session: the input router asks Haiku to condense text Claude was about to read anyway, and keepwarm, only while you have it running, sends a one-word ping over the conversation to keep the cache warm. Your switches, savings totals and keepwarm settings are stored by Claude Code on your own machine.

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

If you also have the separate cache-tax mod installed, turn it off: token-saver includes it, and with both on you would be asked twice before a cold send, and `/keepwarm` and `/cache-tax` would clash.

## Licence

MIT. See [LICENSE](LICENSE). The cache guard and keepwarm (`hooks/cache-tax.ts`, `hooks/status-icons.ts`) are from cache-tax 2.5.1 by Karan Bansal, also MIT: see [LICENSE-cache-tax](LICENSE-cache-tax).
