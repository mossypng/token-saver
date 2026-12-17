import { expect, mock, test } from 'claude-code/testing'

import {
  OPEN_ICON,
  effortFor,
  lowerTo,
  classify,
  halve,
  halveBatch,
  imageSize,
  imageTokens,
  pickModel,
  savedBy,
  savingsLines,
  tally,
  callKey,
  isRoutableFile,
  isRoutableTool,
  mcpText,
  contextWarning,
  paceFrom,
  throughPct,
  isAheadOfPace,
  paceLine,
  paceAlert,
  untilText,
  tidy,
  meterShares,
  meterCells,
  bandRows,
  clockText,
  countdownText,
  freshen,
  lockState,
  nextTickDelay,
  isClockBehind,
  paneUsage,
  savingsTable,
  cacheRow,
  CACHE_COLD_FROM,
  storedPace,
  storedPaceAt,
  haikuCost,
  HAIKU_SHARE,
} from './register'
import type { CacheTaxStatus } from '../types'

test('the context watch warns from 150k tokens', async () => {
  expect(contextWarning(undefined)).toBe(undefined)
  expect(contextWarning(149_999)).toBe(undefined)
  expect(contextWarning(150_000)?.startsWith('Context is 150k tokens')).toBe(true)
  expect(contextWarning(250_000)).toBe(
    'Context is 250k tokens: a good time to write a handover and start fresh.',
  )
  expect(contextWarning(312_400)?.startsWith('Context is 312k tokens')).toBe(true)
})

/**
 * 0.15.0: what the cache guard (folded in from cache-tax) asks of the engine:
 * a store, the session's id and version, and the command list. It shares the
 * session.start, prompt.submit, turn.step and turn.complete hooks with the
 * savers, so a test of those hooks answers these too.
 */
function cacheGuardEngine(on: Parameters<Parameters<typeof test>[1]>[1], own: { usage?: boolean; clock?: boolean } = {}) {
  const stored = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: stored.get(e.key) }) as never)
  on('store.set', (_, e) => {
    stored.set(e.key, e.value)
    return { value: undefined } as never
  })
  on('store.delete', (_, e) => {
    stored.delete(e.key)
    return { value: undefined } as never
  })
  on('session.id', () => ({ value: 's1' }) as never)
  on('session.version', () => ({ value: { version: '2.1.347' } }) as never)
  on('session.model', () => ({ value: 'claude-opus-5-5' }) as never)
  on('command.list', () => ({ value: [] }) as never)
  // A test that answers the clock or usage itself says so with `own`.
  if (!own.clock) on('clock.now', () => ({ value: Date.parse('2026-12-17T10:00:00Z') }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  if (!own.usage) {
    on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 1_000_000 }, rateLimits: [] } }) as never)
  }
  return stored
}

async function bandAfterTurn(
  $: Parameters<Parameters<typeof test>[1]>[0],
  on: Parameters<Parameters<typeof test>[1]>[1],
  tokens: number,
  rateLimits: unknown[] = [],
) {
  let usageCalls = 0
  let modelCalls = 0
  cacheGuardEngine(on, { usage: true, clock: true })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', (_, e) => {
    usageCalls++
    // The plain call only: no breakdown, which would count tokens by API.
    expect((e as { breakdown?: unknown }).breakdown).toBe(undefined)
    return { value: { startedAt: 0, context: { tokens, window: 1_000_000 }, rateLimits } } as never
  })
  on('model.complete', () => {
    modelCalls++
    return { value: { isAnswered: true, text: '', usage: {} } } as never
  })
  on('turn.complete', () => ({ text: '' }) as never)
  on('clock.now', () => ({ value: Date.now() }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Usage is read once at the start (0.15.0) and once at the turn's end; the
  // count below is the turn's.
  usageCalls = 0
  await $.turn.complete({ turnId: 't1', reason: 'end_turn', text: '', answer: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'token-saver',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, bodyColumns: 80 },
  } as never)
  // The band's texts, row by row, joined into one line each from the label.
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
  const buttons = (await ui.findAll({ type: 'Button' })).map(b => b.text ?? '')
  // Whether the Context row itself (the Box whose text starts with its label) holds the gear button.
  const contextBoxes = (await ui.findAll({ type: 'Box', text: 'Context' })).map(b => b.text ?? '')
  const buttonAfterContext = contextBoxes.some(t => t.startsWith('Context') && t.includes(OPEN_ICON))
  await ui.unmount()
  const rowFrom = (label: string) => {
    const i = texts.indexOf(label)
    if (i < 0) return undefined
    const end = texts.findIndex((t, j) => j > i && ['Week', '5-hour', 'Context'].includes(t))
    return texts.slice(i, end < 0 ? undefined : end).join(' ')
  }
  return { warn: rowFrom('Context'), usage: rowFrom('Week'), fiveHour: rowFrom('5-hour'), usageCalls, modelCalls, buttons, buttonAfterContext, texts }
}

test('with no warnings, the band is the gear button alone', async ($, on) => {
  const quiet = await bandAfterTurn($, on, 120_000)
  expect(quiet.buttons).toEqual([OPEN_ICON])
  expect(quiet.warn).toBe(undefined)
})

test('with only the Context line, the gear button sits beside it, with no row of its own', async ($, on) => {
  const r = await bandAfterTurn($, on, 260_000)
  expect(r.buttons).toEqual([OPEN_ICON])
  expect(r.warn).toBe('Context 260k tokens · a good time to write a handover and start fresh.')
  // 0.15.0: the button sits beside the rows, after them in the tree, so the
  // band is only as tall as the Context line.
  expect(r.buttonAfterContext).toBe(true)
})

test('past 150k the band shows the warning, with no model call', async ($, on) => {
  const r = await bandAfterTurn($, on, 260_000)
  expect(r.warn).toBe('Context 260k tokens · a good time to write a handover and start fresh.')
  expect(r.usageCalls).toBe(1)
  expect(r.modelCalls).toBe(0)
})

test('below 150k the band shows nothing', async ($, on) => {
  const r = await bandAfterTurn($, on, 120_000)
  expect(r.warn).toBe(undefined)
  expect(r.modelCalls).toBe(0)
})

const BIG = Array.from({ length: 800 }, (_, i) => `Line ${i + 1}: some long text about the budget and plans.`).join('\n')

function routerEngine(on: Parameters<Parameters<typeof test>[1]>[1], calls: { model: number; edits: number }) {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => {
    calls.model++
    return {
      value: { isAnswered: true, text: 'Summary: a budget file.\nKey excerpts:\n- "Line 1: some long text"', usage: {} },
    } as never
  })
  on('tool.call', (_, e) => {
    if (e.tool === 'Read') {
      return {
        result: { type: 'text', file: { filePath: e.file_path, content: BIG, numLines: 800, startLine: 1, totalLines: 800 } },
      } as never
    }
    if (e.tool === 'Edit') {
      calls.edits++
      return { result: {} } as never
    }
    return { result: { content: [{ type: 'text', text: BIG }] } } as never
  })
}

test('the router condenses only documents and logs, never figures', async () => {
  expect(isRoutableFile('C:\\logs\\server.log')).toBe(true)
  expect(isRoutableFile('C:\\docs\\meeting-notes.pdf')).toBe(true)
  // Notes are usually read to be edited (CLAUDE.md, CHANGELOG.md): never condensed.
  expect(isRoutableFile('C:\\notes\\minutes.md')).toBe(false)
  expect(isRoutableFile('todo.TXT')).toBe(false)
  expect(isRoutableFile('src/app.ts')).toBe(false)
  expect(isRoutableFile('settings.json')).toBe(false)
  // 0.16.0: spreadsheets, bank exports and money-named files keep every figure.
  expect(isRoutableFile('export.csv')).toBe(false)
  expect(isRoutableFile('C:\\data\\Holdings.XLSX')).toBe(false)
  expect(isRoutableFile('bank-2026-11.ofx')).toBe(false)
  expect(isRoutableFile('C:\\docs\\Statement-Nov.pdf')).toBe(false)
  expect(isRoutableFile('C:\\logs\\budget-import.log')).toBe(false)
  // Only the file's own name is read for money words, not its folders.
  expect(isRoutableFile('C:\\finance-app\\logs\\server.log')).toBe(true)
  expect(callKey({ tool: 'mcp__x__y', tool_use_id: '1', b: 2, a: 1 })).toBe(callKey({ tool: 'mcp__x__y', a: 1, b: 2 }))
  expect(mcpText({ content: [{ type: 'text', text: 'a' }, { type: 'image', data: 'x' }] })).toBe(undefined)
  expect(mcpText({ content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] })?.text).toBe('a\nb')
})

test('a big document is condensed, edits wait for an exact read', async ($, on) => {
  const calls = { model: 0, edits: 0 }
  routerEngine(on, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const first = (await $.tool.call({ tool: 'Read', file_path: 'C:\\notes\\project-notes.log' })) as { result?: { file: { content: string } } }
  expect(calls.model).toBe(1)
  expect(first.result?.file.content.startsWith('[token-saver: condensed notes')).toBe(true)

  const blocked = await $.tool.call({ tool: 'Edit', file_path: 'c:/notes/project-notes.log', old_string: 'a', new_string: 'b' })
  expect(typeof blocked.deny).toBe('string')
  expect(calls.edits).toBe(0)

  const exact = (await $.tool.call({ tool: 'Read', file_path: 'C:\\notes\\project-notes.log', offset: 1, limit: 2000 })) as {
    result?: { file: { content: string } }
  }
  expect(exact.result?.file.content).toBe(BIG)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\notes\\project-notes.log', old_string: 'a', new_string: 'b' })
  expect(calls.edits).toBe(1)
})

test('code files are never condensed', async ($, on) => {
  const calls = { model: 0, edits: 0 }
  routerEngine(on, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = (await $.tool.call({ tool: 'Read', file_path: 'src/app.ts' })) as { result?: { file: { content: string } } }
  expect(r.result?.file.content).toBe(BIG)
  expect(calls.model).toBe(0)
})

test('a big connector result is condensed once; the same call again comes back in full', async ($, on) => {
  const calls = { model: 0, edits: 0 }
  routerEngine(on, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const one = (await $.tool.call({ tool: 'mcp__drive__read_file', id: 'abc' } as never)) as {
    result?: { content: { text: string }[] }
  }
  expect(one.result?.content[0].text.startsWith('[token-saver: condensed notes')).toBe(true)
  const two = (await $.tool.call({ tool: 'mcp__drive__read_file', id: 'abc' } as never)) as {
    result?: { content: { text: string }[] }
  }
  expect(two.result?.content[0].text).toBe(BIG)
  expect(calls.model).toBe(1)
})

test('only read-only connector tools are condensed, never money or exact figures', async () => {
  expect(isRoutableTool('mcp__drive__read_file_content')).toBe(true)
  expect(isRoutableTool('mcp__drive__search_files')).toBe(true)
  expect(isRoutableTool('mcp__sf__listRecentSobjectRecords')).toBe(true)
  // Tools that change things: the "call again" advice must never repeat them.
  expect(isRoutableTool('mcp__sf__updateSobjectRecord')).toBe(false)
  expect(isRoutableTool('mcp__docs__update_doc')).toBe(false)
  expect(isRoutableTool('mcp__drive__create_file')).toBe(false)
  expect(isRoutableTool('mcp__x__delete_thing')).toBe(false)
  // Read-only, but numbers a summary could blur.
  expect(isRoutableTool('mcp__ib__get_account_balances')).toBe(false)
  expect(isRoutableTool('mcp__ib__get_price_history')).toBe(false)
  expect(isRoutableTool('mcp__sheets__get_values')).toBe(false)
  expect(isRoutableTool('mcp__sf__soqlQuery')).toBe(false)
  // The app's own tools and non-connector tools.
  expect(isRoutableTool('mcp__ccd_session__list_sessions')).toBe(false)
  expect(isRoutableTool('Read')).toBe(false)
})

test('a big result from a tool that changes things comes back in full', async ($, on) => {
  const calls = { model: 0, edits: 0 }
  routerEngine(on, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = (await $.tool.call({ tool: 'mcp__sf__updateSobjectRecord', id: 'abc' } as never)) as {
    result?: { content: { text: string }[] }
  }
  expect(r.result?.content[0].text).toBe(BIG)
  expect(calls.model).toBe(0)
})

test('a result under 30,000 characters is left alone', async ($, on) => {
  // ~20,000 characters: over the old 8,000 threshold, under the new one.
  const MID = 'x'.repeat(20_000)
  let model = 0
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => {
    model++
    return { value: { isAnswered: true, text: 'notes', usage: {} } } as never
  })
  on('tool.call', (_, e) =>
    e.tool === 'Read'
      ? ({ result: { type: 'text', file: { filePath: e.file_path, content: MID, numLines: 1, startLine: 1, totalLines: 1 } } } as never)
      : ({ result: { content: [{ type: 'text', text: MID }] } } as never),
  )
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const f = (await $.tool.call({ tool: 'Read', file_path: 'C:\\logs\\mid.log' })) as { result?: { file: { content: string } } }
  const c = (await $.tool.call({ tool: 'mcp__drive__read_file', id: 'm' } as never)) as { result?: { content: { text: string }[] } }
  expect(f.result?.file.content).toBe(MID)
  expect(c.result?.content[0].text).toBe(MID)
  expect(model).toBe(0)
})

test('the effort optimiser lowers only simple asks, and leaves work alone', async () => {
  expect(effortFor('What time zone is Perth in?')).toEqual({ level: 'low', reason: 'a simple question' })
  expect(effortFor('Is cache-tax still enabled?')?.level).toBe('low')
  // "installed" is a work word, so this one is (conservatively) left alone.
  expect(effortFor('Is cache-tax still installed?')).toBe(undefined)
  expect(effortFor('Thanks!')?.level).toBe('low')
  expect(effortFor('Explain what a hook is')?.level).toBe('medium')
  // Carry-on replies from this very session: the work is in the conversation.
  for (const t of ['Yes, build it', 'Yes, re-test', '* Yes, test it live', 'ok', 'Move to next mod']) {
    expect(effortFor(t)).toBe(undefined)
  }
  // Real work or deep thinking stays put, however short.
  expect(effortFor('Why does the screenshot test fail?')).toBe(undefined)
  expect(effortFor('What should I change in the deploy script?')).toBe(undefined)
  expect(effortFor('Can you review these mods and recommend which to install?')).toBe(undefined)
  // Slash commands, attachments, and long messages are left alone.
  expect(effortFor('/savings')).toBe(undefined)
  expect(effortFor('What is this?', true)).toBe(undefined)
  expect(effortFor('What is ' + 'x '.repeat(200) + '?')).toBe(undefined)
  expect(effortFor('Tell me a story')).toBe(undefined)
})

test('effort is only ever lowered', async () => {
  expect(lowerTo('high', 'low')).toBe('low')
  expect(lowerTo('max', 'medium')).toBe('medium')
  expect(lowerTo('medium', 'medium')).toBe(undefined)
  expect(lowerTo('low', 'medium')).toBe(undefined)
  expect(lowerTo(undefined, 'low')).toBe(undefined)
  expect(lowerTo(8000, 'low')).toBe(undefined)
})

test('a simple question runs at low effort on every step; a task does not', async ($, on) => {
  const sent: unknown[] = []
  cacheGuardEngine(on)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.step', async function* (_, e) {
    sent.push(e.effort)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.turn.start({ text: 'What day is it today?', turnId: 't1' } as never)
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'opus', effort: 'high', messageCount: 1 } as never)) {}
  for await (const _ of $.turn.step({ turnId: 't1', index: 1, model: 'opus', effort: 'high', messageCount: 3 } as never)) {}

  await $.turn.start({ text: 'Yes, build it', turnId: 't2' } as never)
  for await (const _ of $.turn.step({ turnId: 't2', index: 0, model: 'opus', effort: 'high', messageCount: 5 } as never)) {}

  expect(sent).toEqual(['low', 'low', 'high'])
})

const SPAWN = { description: 'Task', subagentType: 'general-purpose', parentModel: 'claude-opus-5-5' }

test('the selector sorts helper tasks by risk and kind', async () => {
  expect(classify('Read README.md and summarise what the project does.', 'Summarise readme')).toBe('haiku')
  expect(classify('Find every file that mentions invoices.', 'Find files')).toBe('keep')
  expect(classify('Implement the date parser and add tests.', 'Build parser')).toBe('sonnet')
  expect(classify('Security-review the source of this plugin.', 'Audit plugin')).toBe('keep')
  expect(classify('Read the logs and fix the failing step.', 'Fix step')).toBe('sonnet')
  expect(classify('Deploy the worker to production.', 'Deploy')).toBe('keep')
  expect(classify('Summarise this. ' + 'x'.repeat(7000), 'Long')).toBe('keep')
})

test('file names and web addresses do not sway the selector', async () => {
  // The first live test: "CHANGELOG" matched "change" and sent this to Sonnet.
  const live =
    'Read the file C:\\Users\\me\\.claude\\dev-mods\\x\\token-saver\\CHANGELOG.md and list the version numbers it mentions, one per line.'
  expect(classify(live, 'List changelog versions')).toBe('haiku')
  expect(classify('Fetch https://example.com/deploy/security and summarise it.', 'Summarise page')).toBe('haiku')
  expect(classify('Read security-notes.md and summarise it.', 'Summarise notes')).toBe('haiku')
  // Real words outside paths still count.
  expect(classify('Read config.json and change the port.', 'Change port')).toBe('sonnet')
  expect(classify('Read deploy.md, then deploy the site.', 'Deploy site')).toBe('keep')
})

test('the selector never moves a helper up, and leaves cheap agent types alone', async () => {
  expect(pickModel({ ...SPAWN, prompt: 'Read notes.md and list the dates.' })).toBe('haiku')
  expect(pickModel({ ...SPAWN, prompt: 'Write a script that renames photos.' })).toBe('sonnet')
  expect(pickModel({ ...SPAWN, prompt: 'Plan the refactor of the app.' })).toBe(undefined)
  // On a Sonnet session, a standard task stays; a simple one still drops to Haiku.
  expect(pickModel({ ...SPAWN, parentModel: 'claude-sonnet-5-5', prompt: 'Write a script.' })).toBe(undefined)
  expect(pickModel({ ...SPAWN, parentModel: 'claude-sonnet-5-5', prompt: 'Read a.md.' })).toBe('haiku')
  // On a Haiku session nothing changes.
  expect(pickModel({ ...SPAWN, parentModel: 'claude-haiku-5-5', prompt: 'Read a.md.' })).toBe(undefined)
  // Explore may already run on something cheap: never raised to Sonnet.
  expect(pickModel({ ...SPAWN, subagentType: 'Explore', prompt: 'Write a script.' })).toBe(undefined)
  expect(pickModel({ ...SPAWN, subagentType: 'Plan', prompt: 'Read a.md.' })).toBe(undefined)
})

test('a spawn gets its model, and one with a model or a fork is left alone', async ($, on) => {
  const seen: (string | undefined)[] = []
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => {
    seen.push(e.model)
    return { model: e.model ?? 'inherit', agentId: 'a1' }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  await $.agent.spawn({ prompt: 'Read README.md and summarise it.' })
  await $.agent.spawn({ prompt: 'Read README.md and summarise it.', model: 'opus' })
  await $.agent.spawn({ prompt: 'Write a backup script.' })
  expect(seen).toEqual(['haiku', 'opus', 'sonnet'])
})

test('/savings lists helpers moved by model', async () => {
  const lines = savingsLines('This session', {
    subagents: { count: 3, tokens: 0, estimated: 0, byModel: { haiku: 2, sonnet: 1 } },
  })
  expect(lines[1]).toBe('  Subagent model selector: 3 helpers moved to cheaper models (2 to Haiku, 1 to Sonnet)')
})

const PANE = {
  plugin: 'token-saver',
  component: 'Pane',
  requestId: 'token-saver',
  props: {
    title: 'Token saver',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// A 1x1 PNG header is enough for the size reader; this one says 800 x 450.
function pngHeader(w: number, h: number): string {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]
  const be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
  const all = [...bytes, ...be(w), ...be(h), 8, 2, 0, 0]
  const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let out = ''
  for (let i = 0; i < all.length; i += 3) {
    const [a, b = 0, c = 0] = all.slice(i, i + 3)
    const n = (a << 16) | (b << 8) | c
    out += B[(n >> 18) & 63] + B[(n >> 12) & 63] + B[(n >> 6) & 63] + B[n & 63]
  }
  return out
}

test('a screenshot without a scale is halved; one with a scale is left alone', async () => {
  expect(halve({ action: 'screenshot' }).input.scale).toBe(0.5)
  // A zoom is for fine detail: left at full size.
  expect(halve({ action: 'zoom', region: [0, 0, 10, 10] }).input.scale).toBe(undefined)
  expect(halve({ action: 'zoom', region: [0, 0, 10, 10] }).count).toBe(0)
  expect(halve({ action: 'screenshot', scale: 1 }).input.scale).toBe(1)
  expect(halve({ action: 'left_click', coordinate: [1, 2] }).count).toBe(0)
})

test('screenshots inside a browser batch are halved', async () => {
  const { actions, count } = halveBatch([
    { name: 'navigate', input: { url: 'https://example.com' } },
    { name: 'computer', input: { action: 'screenshot' } },
    { name: 'computer', input: { action: 'left_click', coordinate: [1, 2] } },
  ])
  expect(count).toBe(1)
  expect((actions as { input: { scale?: number } }[])[1].input.scale).toBe(0.5)
  expect((actions as { input: { scale?: number } }[])[2].input.scale).toBe(undefined)
})

test('in a batch, only the screenshots this mod halved are counted', async () => {
  const { halved } = halveBatch([
    { name: 'computer', input: { action: 'screenshot', scale: 1 } },
    { name: 'computer', input: { action: 'scroll', coordinate: [1, 2] } },
    { name: 'computer', input: { action: 'screenshot' } },
  ])
  expect(halved).toEqual([false, true])
  // A zoom keeps its place in the pairing but is never halved.
  expect(halveBatch([
    { name: 'computer', input: { action: 'zoom', region: [0, 0, 10, 10] } },
    { name: 'computer', input: { action: 'screenshot' } },
  ]).halved).toEqual([false, true])
  const counted = tally([pngHeader(800, 600), pngHeader(400, 300)], halved)
  expect(counted.length).toBe(1)
  expect(counted[0]).toEqual({ tokens: 480, isEstimate: false })
  // Images that can't be paired fall back to one estimate per halved shot.
  expect(tally([], halved)).toEqual([{ tokens: 900, isEstimate: true }])
})

test('image size and savings are read from a PNG', async () => {
  const b64 = pngHeader(800, 450)
  expect(imageSize(b64)).toEqual({ w: 800, h: 450 })
  expect(imageTokens(800, 450)).toBe(480)
  const s = savedBy(b64)
  expect(s.isEstimate).toBe(false)
  expect(s.tokens > 1000).toBe(true)
  expect(savedBy('not-an-image').isEstimate).toBe(true)
})

test('the browser tool call gets scale 0.5 and the saving is counted', async ($, on) => {
  let seenScale: unknown
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => {
    seenScale = (e as unknown as { scale?: number }).scale
    return { result: { content: [{ type: 'image', data: pngHeader(800, 450), mimeType: 'image/png' }] } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'mcp__Claude_Browser__computer', action: 'screenshot' } as never)
  expect(seenScale).toBe(0.5)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // 0.14.0: savings are a table; the screenshot saver has a row with tokens in both columns.
  const row = await ui.find({ type: 'Text', text: 'Half-size browser screenshots' })
  expect(row !== undefined).toBe(true)
  expect((await ui.findAll({ type: 'Text', text: /tokens$/ })).length >= 2).toBe(true)
  await ui.unmount()
})

test('the pane shows the switch, on every surface', async ($, on) => {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Half-size browser/ }))?.text).toBe('Half-size browser screenshots')
    await ui.unmount()
  }
})

// ---------- 0.7.0: usage pacer, early context mark, Bash tidier ----------

const H = 3600_000
const NOW = Date.parse('2026-12-12T00:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()

test('the context mark drops to 100k only when the week is ahead of pace', async () => {
  expect(contextWarning(120_000)).toBe(undefined)
  // One wording at either mark (0.14.0).
  expect(contextWarning(120_000, true)).toBe('Context is 120k tokens: a good time to write a handover and start fresh.')
  expect(contextWarning(99_999, true)).toBe(undefined)
  expect(contextWarning(260_000, true)).toBe(
    'Context is 260k tokens: a good time to write a handover and start fresh.',
  )
})

test('the pacer reads the 5-hour and weekly windows', async () => {
  expect(paceFrom([])).toBe(null)
  expect(paceFrom([{ kind: 'spend_limit', percentUsed: 5 }])).toBe(null)
  const p = paceFrom([
    { kind: 'five_hour', percentUsed: 30, resetsAt: iso(NOW + 2 * H + 10 * 60_000) },
    { kind: 'seven_day', percentUsed: 62, resetsAt: iso(NOW + 92.4 * H) },
  ])
  // 92.4h of 168h left: 45% through the week.
  expect(throughPct(p?.week?.resetsAt, 'seven_day', NOW)).toBe(45)
  expect(isAheadOfPace(p, NOW)).toBe(true)
  expect(paceLine(p, NOW)).toBe('Week 62% used, 45% through (ahead of pace) · 5-hour 30% used, resets in 2h 10m')
  expect(paceAlert(p, NOW)?.startsWith('Usage: Week 62%')).toBe(true)
})

test('the pacer stays quiet on pace, and speaks for a nearly spent 5-hour window', async () => {
  const onPace = { week: { pct: 40, resetsAt: iso(NOW + 92.4 * H) }, fiveHour: { pct: 20 } }
  expect(isAheadOfPace(onPace, NOW)).toBe(false)
  expect(paceAlert(onPace, NOW)).toBe(undefined)
  expect(paceLine(onPace, NOW)).toBe('Week 40% used, 45% through (on pace) · 5-hour 20% used')
  const hot = { ...onPace, fiveHour: { pct: 80, resetsAt: iso(NOW + 25 * 60_000) } }
  expect(paceAlert(hot, NOW)).toBe('Usage: Week 40% used, 45% through (on pace) · 5-hour 80% used, resets in 25m')
  // No reset time: no verdict, never "ahead".
  expect(isAheadOfPace({ week: { pct: 90 } }, NOW)).toBe(false)
  expect(untilText(iso(NOW + 3 * 24 * H + 4 * H), NOW)).toBe('3d 4h')
  expect(untilText(undefined, NOW)).toBe(undefined)
})

test('the band shows the pacer and the early context warning together', async ($, on) => {
  const now = Date.now()
  const r = await bandAfterTurn($, on, 120_000, [
    { kind: 'seven_day', percentUsed: 80, resetsAt: new Date(now + 84 * H).toISOString() },
    { kind: 'five_hour', percentUsed: 10, resetsAt: new Date(now + 4 * H).toISOString() },
  ])
  // Columns since 0.13.0: figure, week gone, then the countdown and its clock time; no pace words.
  expect(r.usage?.startsWith('Week 80% 50% of week gone 3d 12h · ')).toBe(true)
  expect(r.fiveHour?.startsWith('5-hour 10% 4h')).toBe(true)
  expect(r.warn).toBe(
    'Context 120k tokens · a good time to write a handover and start fresh.',
  )
  expect(r.usageCalls).toBe(1)
  expect(r.modelCalls).toBe(0)
})

test('on pace, 120k shows no warning, but the Week line still shows, in grey, with the gear', async ($, on) => {
  const now = Date.now()
  const r = await bandAfterTurn($, on, 120_000, [
    { kind: 'seven_day', percentUsed: 20, resetsAt: new Date(now + 84 * H).toISOString() },
  ])
  expect(r.usage?.startsWith('Week 20% 50% of week gone 3d 12h · ')).toBe(true)
  expect(r.warn).toBe(undefined)
  expect(r.buttons).toEqual([OPEN_ICON])
})

test('tidy drops colour codes, progress redraws, npm notices and repeats, and nothing else', async () => {
  expect(tidy('\x1b[32m(pass)\x1b[0m one\r\n\x1b[1mdone\x1b[22m')).toBe('(pass) one\ndone')
  expect(tidy('Downloading 10%\rDownloading 55%\rDownloading 100%\nok')).toBe('Downloading 100%\nok')
  expect(tidy('added 3 packages\nnpm notice New major version of npm available!\nnpm notice Run npm i -g npm')).toBe(
    'added 3 packages',
  )
  expect(tidy(['a', 'b', 'b', 'b', 'b', 'b', 'c'].join('\n'))).toBe(
    'a\nb\n[token-saver: the line above repeated 4 more times]\nc',
  )
  // Three in a row are kept as they are; blank lines are never folded.
  expect(tidy('x\nx\nx')).toBe('x\nx\nx')
  expect(tidy('\n\n\n\n\nend')).toBe('\n\n\n\n\nend')
  // Errors pass through word for word.
  const err = 'Error: Cannot find module "./x"\n    at load (a.js:1:2)\n    at run (b.js:3:4)'
  expect(tidy(err)).toBe(err)
  expect(tidy('')).toBe('')
})

test('noisy Bash output is tidied; small or clean output is left exactly', async ($, on) => {
  const noisy = Array.from({ length: 200 }, () => '\x1b[33mwarn\x1b[0m: retrying').join('\n') + '\nFAIL src/a.test.ts'
  let out = noisy
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: { stdout: out, stderr: '', interrupted: false } }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const r = (await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)) as { result?: { stdout: string } }
  expect(r.result?.stdout).toBe('warn: retrying\n[token-saver: the line above repeated 199 more times]\nFAIL src/a.test.ts')

  out = 'hello\x1b[0m'
  const small = (await $.tool.call({ tool: 'Bash', command: 'echo hi' } as never)) as { result?: { stdout: string } }
  expect(small.result?.stdout).toBe('hello\x1b[0m')
})

test('PowerShell output is tidied by the same rules (0.16.0)', async ($, on) => {
  const noisy = Array.from({ length: 120 }, () => '\x1b[32mDownloading package...\x1b[0m').join('\n') + '\nError: access denied'
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: { stdout: noisy, stderr: '', interrupted: false } }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = (await $.tool.call({ tool: 'PowerShell', command: 'npm install' } as never)) as { result?: { stdout: string } }
  expect(r.result?.stdout).toBe(
    'Downloading package...\n[token-saver: the line above repeated 119 more times]\nError: access denied',
  )
})

// ---------- 0.9.1: half-height bar meters, no pace line ----------

test('a meter splits its track into fill, fill past pace, and empty', async () => {
  expect(meterShares({ pct: 0, fill: 'plain', over: 'plain' })).toEqual({ fill: 0, over: 0, empty: 100 })
  expect(meterShares({ pct: 42, fill: 'plain', over: 'plain' })).toEqual({ fill: 42, over: 0, empty: 58 })
  // Ahead of pace: use past the pace is its own share.
  expect(meterShares({ pct: 90, pace: 81, fill: 'plain', over: 'warn' })).toEqual({ fill: 81, over: 9, empty: 10 })
  // Under pace: no share past it.
  expect(meterShares({ pct: 30, pace: 60, fill: 'plain', over: 'warn' })).toEqual({ fill: 30, over: 0, empty: 70 })
  // Out-of-range readings stay inside the track.
  expect(meterShares({ pct: 120, fill: 'plain', over: 'plain' })).toEqual({ fill: 100, over: 0, empty: 0 })
  // Any use above 0 fills at least one cell's worth; 0 stays empty.
  expect(meterShares({ pct: 1, fill: 'plain', over: 'plain' }, 10)).toEqual({ fill: 10, over: 0, empty: 90 })
  expect(meterShares({ pct: 0, fill: 'plain', over: 'plain' }, 10)).toEqual({ fill: 0, over: 0, empty: 100 })
  expect(meterShares({ pct: 42, fill: 'plain', over: 'plain' }, 10)).toEqual({ fill: 42, over: 0, empty: 58 })
})

test('the meter stretches over the spare width, never under 12 cells', async () => {
  expect(meterCells(undefined)).toBe(12)
  expect(meterCells(50)).toBe(12)
  expect(meterCells(96)).toBe(28)
  expect(meterCells(200)).toBe(132)
})

test('the band puts warning colour only on what needs attention', async () => {
  const ahead = {
    week: { pct: 62, resetsAt: iso(NOW + 92.4 * H) },
    fiveHour: { pct: 30, resetsAt: iso(NOW + 2 * H + 10 * 60_000) },
  }
  const rows = bandRows(ahead, 160_000, NOW)
  expect(rows.map(r => r.label)).toEqual(['Week', '5-hour', 'Context'])
  // Ahead of pace (62% used, 45% through), the whole Week bar and figure are amber; the 5-hour bar is not.
  expect(rows[0].bar).toEqual({ pct: 62, fill: 'warn', over: 'warn' })
  expect(rows[1].bar).toEqual({ pct: 30, fill: 'plain', over: 'plain' })
  // Context has no meter, so its line runs the full width.
  expect(rows[2].bar).toBe(undefined)
  const all = (r: (typeof rows)[number]) => [...r.parts, ...(r.middle ?? []), ...(r.reset ?? [])]
  const warned = rows.flatMap(all).filter(x => x.tone === 'warn').map(x => x.text)
  expect(warned).toEqual(['62%', '160k tokens'])
  // A 5-hour window at 75% or more: its fill and number turn yellow.
  const hot = bandRows({ fiveHour: { pct: 80, resetsAt: iso(NOW + 25 * 60_000) } }, null, NOW)
  expect(hot[0].bar).toEqual({ pct: 80, fill: 'warn', over: 'warn' })
  // On pace and a small context: the Week line still shows, with no yellow anywhere.
  const calm = bandRows({ week: { pct: 40, resetsAt: iso(NOW + 92.4 * H) } }, 80_000, NOW)
  expect(calm.map(r => r.label)).toEqual(['Week'])
  expect(calm[0].bar).toEqual({ pct: 40, fill: 'plain', over: 'plain' })
  expect(calm.flatMap(all).filter(x => x.tone === 'warn')).toEqual([])
  // No reading yet: no rows (the band is then the gear alone).
  expect(bandRows(null, null, NOW)).toEqual([])
})

// ---------- 0.13.0: columns, clock times, locked state, countdown ----------
// Times are built in local time, so these hold in any time zone.
// Sunday 13/12/2026 8:00 pm starts the week; it resets Sunday 20/12/2026 8:00 pm.
const local = (d: number, hr: number, min = 0) => new Date(2026, 11, d, hr, min).getTime()
const RESET = local(20, 20)

test('clock times are local, with the weekday when not today', async () => {
  expect(clockText(local(13, 20), local(13, 15, 50))).toBe('8:00 pm')
  expect(clockText(local(13, 9, 5), local(13, 1))).toBe('9:05 am')
  expect(clockText(local(14, 0), local(13, 15))).toBe('Mon 12:00 am')
  expect(clockText(RESET, local(14, 10))).toBe('Sun 8:00 pm')
})

test('the countdown shows whole minutes, then seconds in the last minute', async () => {
  const now = local(13, 15, 50)
  expect(countdownText(local(13, 20), now)).toBe('4h 10m')
  expect(countdownText(now + 61_000, now)).toBe('2m')
  expect(countdownText(now + 60_000, now)).toBe('60s')
  expect(countdownText(now + 42_300, now)).toBe('43s')
  expect(countdownText(now - 5_000, now)).toBe('0s')
  expect(countdownText(now + 3 * 24 * H + 4 * H, now)).toBe('3d 4h')
})

test('the clock ticks as the minute turns, then every second in the last minute', async () => {
  const now = local(13, 15, 50)
  expect(nextTickDelay(null, now)).toBe(60_000)
  expect(nextTickDelay({ week: { pct: 100, resetsAt: iso(now + 4 * H + 30_000) } }, now)).toBe(30_000)
  expect(nextTickDelay({ fiveHour: { pct: 100, resetsAt: iso(now + 42_300) } }, now)).toBe(300)
  // A reset already passed is not waited on.
  expect(nextTickDelay({ week: { pct: 100, resetsAt: iso(now - 1000) } }, now)).toBe(60_000)
})

test('a limit at 100% locks the band until its reset; the week comes first', async () => {
  const now = local(13, 15, 50)
  const both = {
    week: { pct: 100, resetsAt: iso(local(13, 20)) },
    fiveHour: { pct: 19, resetsAt: iso(now + 20 * 60_000) },
  }
  expect(lockState(both, now)).toEqual({
    kind: 'seven_day',
    title: 'Weekly limit reached',
    back: 'Back at 8:00 pm · 4h 10m to go',
    until: '4h 10m',
    waitPct: 98,
    other: '5-hour window 19% · resets in 20m',
  })
  // The week resets within 7 days of now (further off would mean the PC clock is behind).
  const five = lockState({ week: { pct: 40, resetsAt: iso(local(19, 20)) }, fiveHour: { pct: 100, resetsAt: iso(now + 20 * 60_000) } }, now)
  expect(five?.title).toBe('5-hour limit reached')
  expect(five?.other?.startsWith('Week window 40% · resets in ')).toBe(true)
  // Under 100%, or past the reset, nothing is locked.
  expect(lockState({ week: { pct: 99, resetsAt: iso(RESET) } }, now)).toBe(undefined)
  const passed = { week: { pct: 100, resetsAt: iso(now - 1000) } }
  expect(lockState(passed, now)).toBe(undefined)
  // A window past its reset reads 0% until the next reading.
  expect(freshen(passed, now)).toEqual({ week: { pct: 0 } })
})

test('the locked band shows the limit, when it is back, and the countdown', async ($, on) => {
  const now = Date.now()
  // 300k tokens: past the context mark, but the Context line stays hidden while locked (0.14.0).
  const r = await bandAfterTurn($, on, 300_000, [
    { kind: 'seven_day', percentUsed: 100, resetsAt: new Date(now + 4 * H + 10 * 60_000 + 30_000).toISOString() },
    { kind: 'five_hour', percentUsed: 19, resetsAt: new Date(now + 20 * 60_000 + 30_000).toISOString() },
  ])
  expect(r.texts.includes('Weekly limit reached')).toBe(true)
  expect(r.texts.some(t => t.startsWith('Back at ') && t.endsWith(' · 4h 11m to go'))).toBe(true)
  expect(r.texts.includes('4h 11m')).toBe(true)
  // The footer's countdown label is gone (0.14.0); the other window stays.
  expect(r.texts.includes('Week countdown')).toBe(false)
  expect(r.warn).toBe(undefined)
  expect(r.texts.some(t => t.startsWith('5-hour window 19% · resets in 2'))).toBe(true)
  // The normal rows give way to the locked block; the gear stays.
  expect(r.usage).toBe(undefined)
  expect(r.buttons).toEqual([OPEN_ICON])
})

// ---------- 0.14.0: PC clock behind, pane refresh ----------

test('a reset further off than its window means the PC clock is behind', async () => {
  // Seen on 14/12/2026: a 5-hour reset 22h 47m away, with the PC clock about 18 hours behind.
  const now = local(13, 23, 53)
  const behind = {
    week: { pct: 14, resetsAt: iso(RESET) },
    fiveHour: { pct: 5, resetsAt: iso(local(14, 22, 40)) },
  }
  expect(isClockBehind(behind, now)).toBe(true)
  expect(isClockBehind({ fiveHour: { pct: 5, resetsAt: iso(now + 4 * H) } }, now)).toBe(false)
  expect(isClockBehind({ week: { pct: 5, resetsAt: iso(now + 7 * 24 * H + 60_000) } }, now)).toBe(false)
  expect(isClockBehind(null, now)).toBe(false)
  // No pace verdict from a wrong clock: the Week stays grey.
  expect(isAheadOfPace(behind, now)).toBe(false)
  const rows = bandRows(behind, null, now)
  expect(rows.map(r => r.label)).toEqual(['Week', '5-hour', 'Clock'])
  // Countdowns and "% of week gone" give way; the reset times (from Claude) stay.
  expect(rows[0].middle).toEqual([])
  expect(rows[1].reset?.map(x => x.text)).toEqual(['–', 'Mon 10:40 pm'])
  expect(rows[2].parts[0]).toEqual({ text: 'PC clock is behind', tone: 'warn' })
  // Locked with the clock behind: the reset time, not a countdown.
  const lock = lockState({ fiveHour: { pct: 100, resetsAt: iso(local(14, 22, 40)) } }, now)
  expect(lock?.until).toBe('Mon 10:40 pm')
  expect(lock?.back).toBe('Back at Mon 10:40 pm · PC clock is behind')
})

test('the pane colours its meters as the band does, and red while locked', async () => {
  const now = local(13, 15, 50)
  const p = { week: { pct: 60, resetsAt: iso(local(16, 20)) }, fiveHour: { pct: 80, resetsAt: iso(now + 2 * H) } }
  const rows = paneUsage(p, now)
  expect(rows.map(r => [r.label, r.tone])).toEqual([['Week', 'warn'], ['5-hour', 'warn']])
  expect(rows[0].detail).toBe('55% of week gone · resets Wed 8:00 pm, in 3d 4h')
  expect(rows[1].detail).toBe('resets 5:50 pm, in 2h 0m')
  const locked = paneUsage({ week: { pct: 10, resetsAt: iso(local(19, 20)) }, fiveHour: { pct: 100, resetsAt: iso(now + 2 * H) } }, now)
  expect(locked[0].tone).toBe('plain')
  expect(locked[1]).toEqual({ label: '5-hour', pct: 100, tone: 'error', detail: 'Back at 5:50 pm · 2h 0m to go' })
  expect(paneUsage(null, now)).toEqual([])
})

test('the savings table has a row per saver used, and a token total', async () => {
  const mine = { bash: { count: 1, tokens: 394, estimated: 1 } }
  const all = {
    bash: { count: 3, tokens: 1200, estimated: 3 },
    effort: { count: 2, tokens: 0, estimated: 0, byModel: { low: 2 } },
  }
  expect(savingsTable(mine, all)).toEqual([
    { name: 'Effort optimiser', session: '–', all: '2 replies' },
    { name: 'Shell output tidier', session: '394 tokens', all: '1,200 tokens' },
    { name: 'Total', session: '~394 tokens', all: '~1,200 tokens' },
  ])
  expect(savingsTable({}, {})).toEqual([])
})

test('the pane groups the switches and says how many are on', async ($, on) => {
  cacheGuardEngine(on)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
  expect(texts.includes('Saving tokens')).toBe(true)
  expect(texts.includes('Watching usage')).toBe(true)
  // 0.15.0: the cache watch is a real switch now, so eight in all.
  expect(texts.includes('8 of 8 switches on')).toBe(true)
  expect(texts.includes('Cache watch')).toBe(true)
  expect(texts.includes('Nothing saved yet.')).toBe(true)
  // Each switch has its note under it.
  expect(texts.includes('Lowers thinking effort for simple questions; never raises it.')).toBe(true)
  expect(texts.some(t => t.includes('handled by cache-tax'))).toBe(false)
  // No reading yet: no Usage section.
  expect(texts.includes('Usage')).toBe(false)
  await ui.unmount()
})

// ---------- Cache watch (0.15.0) ----------

const CACHE: CacheTaxStatus = {
  keepwarm: 'off',
  leftMs: 0,
  always: false,
  alwaysMs: null,
  autoWarm: false,
  guard: 'refuse',
  guardFloorUsd: null,
  guardLimits: null,
  cold: false,
  stopped: null,
  coldWrites: 0,
  pingSkipped: false,
  idlePingUsd: null,
  contextTokens: 180_000,
}

test('the Cache line shows only what needs attention', async () => {
  // Nothing read, or a warm cache: no line.
  expect(cacheRow(undefined, true)).toBe(undefined)
  expect(cacheRow(CACHE, true)).toBe(undefined)
  // Cold and big: a warning with the size, while the watch is on.
  const cold = cacheRow({ ...CACHE, cold: true }, true)
  expect(cold?.label).toBe('Cache')
  // Blue and bold, apart from the amber of a usage limit.
  expect(cold?.parts[0]).toEqual({ text: 'cold', tone: 'cold', bold: true })
  expect(cold?.parts[1]?.text).toBe('your next message rewrites up to 180k tokens.')
  expect(cold?.mustShow).toBe(undefined)
  // The switch off, a small context, or an unknown state: no line.
  expect(cacheRow({ ...CACHE, cold: true }, false)).toBe(undefined)
  expect(cacheRow({ ...CACHE, cold: true, contextTokens: CACHE_COLD_FROM - 1 }, true)).toBe(undefined)
  expect(cacheRow({ ...CACHE, cold: null }, true)).toBe(undefined)
  expect(cacheRow({ ...CACHE, cold: true, contextTokens: null }, true)).toBe(undefined)
})

test('a running keepwarm always shows, even with the switch off: its pings cost tokens', async () => {
  const on = cacheRow({ ...CACHE, keepwarm: 'on', leftMs: 80 * 60_000 }, false)
  expect(on?.mustShow).toBe(true)
  expect(on?.parts.map(p => p.text)).toEqual(['keepwarm on', '1h 20m left', 'pings cost tokens; /keepwarm off to stop'])
  const skipped = cacheRow({ ...CACHE, keepwarm: 'on', leftMs: 60_000, pingSkipped: true }, true)
  expect(skipped?.parts[2]?.text).toBe('ping budget reached, no more pings')
  const stopped = cacheRow({ ...CACHE, keepwarm: 'stopped', stopped: 'cache reads were zero' }, false)
  expect(stopped?.parts).toEqual([
    { text: 'keepwarm stopped', tone: 'warn' },
    { text: 'cache reads were zero', tone: 'dim' },
  ])
})

test('the Cache line goes under the other rows', async () => {
  const row = cacheRow({ ...CACHE, cold: true }, true)
  const rows = bandRows(null, 260_000, 0, row)
  expect(rows.map(r => r.label)).toEqual(['Context', 'Cache'])
  expect(bandRows(null, null, 0, undefined)).toEqual([])
})

test('one session start registers the savers\' commands and the cache guard\'s', async ($, on) => {
  cacheGuardEngine(on)
  const names: string[] = []
  on('command.register', (_, e) => {
    names.push(e.name)
    return { value: { command: e.name } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect([...names].sort()).toEqual(['cache-tax', 'keepwarm', 'savings', 'switchboard'])
})

// ---------- Usage when a chat is opened (0.15.0) ----------

const LIMITS = [
  { kind: 'seven_day', percentUsed: 40, resetsAt: '2026-12-20T09:00:00.000Z' },
  { kind: 'five_hour', percentUsed: 31, resetsAt: '2026-12-17T13:00:00.000Z' },
]

test('a stored reading is read back only when it has the shape of one', async () => {
  expect(storedPace(undefined)).toBe(null)
  expect(storedPace('40%')).toBe(null)
  expect(storedPace({})).toBe(null)
  expect(storedPace({ week: { pct: '40' } })).toBe(null)
  expect(storedPace({ week: { pct: 40, resetsAt: 5 } })).toBe(null)
  expect(storedPace({ week: { pct: 40, resetsAt: 'x' }, other: 1 })).toEqual({ week: { pct: 40, resetsAt: 'x' } })
  expect(storedPace({ fiveHour: { pct: 31 } })).toEqual({ fiveHour: { pct: 31 } })
})

test('an opened chat shows the last stored reading before any reply', async ($, on) => {
  const stored = cacheGuardEngine(on)
  stored.set('pace-1', { week: { pct: 40, resetsAt: LIMITS[0].resetsAt }, fiveHour: { pct: 31, resetsAt: LIMITS[1].resetsAt } })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'token-saver',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, bodyColumns: 100 },
  } as never)
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
  await ui.unmount()
  expect(texts.includes('Week')).toBe(true)
  expect(texts.includes('40%')).toBe(true)
  expect(texts.includes('5-hour')).toBe(true)
  expect(texts.includes('31%')).toBe(true)
})

test('each fresh reading is stored for the next chat to open with', async ($, on) => {
  const stored = cacheGuardEngine(on, { usage: true })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1_000, window: 1_000_000 }, rateLimits: LIMITS } }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  stored.delete('pace-1')
  await $.turn.complete({ turnId: 't1', reason: 'end_turn', text: '', answer: '' } as never)
  // 0.16.1: with the time it was taken.
  const saved = stored.get('pace-1') as { at?: unknown }
  expect(storedPace(saved)).toEqual({
    week: { pct: 40, resetsAt: LIMITS[0].resetsAt },
    fiveHour: { pct: 31, resetsAt: LIMITS[1].resetsAt },
  })
  expect(typeof saved.at).toBe('number')
  expect(storedPaceAt(saved)).toBe(saved.at as number)
  expect(storedPaceAt({ week: { pct: 1 } })).toBe(0)
})

test('a chat left open picks up a reading another chat saves, on the band\'s next tick', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-17T10:00:00Z') })
  const stored = cacheGuardEngine(on, { clock: true })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
  const band = async () => {
    const ui = await $.ui.mount({
      plugin: 'token-saver',
      component: 'AbovePrompt',
      surface: 'desktop',
      props: { hasSurvey: false, bodyColumns: 100 },
    } as never)
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
    await ui.unmount()
    return texts
  }
  // Opened with nothing stored: no usage rows.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await band()).includes('Week')).toBe(false)
  // Another chat gets a reply and stores its reading; within a minute this one shows it.
  stored.set('pace-1', { week: { pct: 40, resetsAt: LIMITS[0].resetsAt } })
  await clock.advance(61_000)
  const texts = await band()
  expect(texts.includes('Week')).toBe(true)
  expect(texts.includes('40%')).toBe(true)
  // 0.16.1: a newer reading from another chat replaces this one; an older one does not.
  stored.set('pace-1', { week: { pct: 55, resetsAt: LIMITS[0].resetsAt }, at: Date.parse('2026-12-17T10:05:00Z') })
  await clock.advance(61_000)
  expect((await band()).includes('55%')).toBe(true)
  stored.set('pace-1', { week: { pct: 20, resetsAt: LIMITS[0].resetsAt }, at: Date.parse('2026-12-17T09:00:00Z') })
  await clock.advance(61_000)
  const kept = await band()
  expect(kept.includes('55%')).toBe(true)
  expect(kept.includes('20%')).toBe(false)
})

test('showing and running the band asks Claude nothing: no model call, no fork, no token count', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-17T10:00:00Z') })
  const stored = cacheGuardEngine(on, { clock: true, usage: true })
  stored.set('pace-1', { week: { pct: 40, resetsAt: LIMITS[0].resetsAt } })
  const calls = { model: 0, fork: 0, breakdown: 0 }
  on('model.complete', () => {
    calls.model++
    return { value: { isAnswered: true, text: '', usage: {} } } as never
  })
  on('model.fork', () => {
    calls.fork++
    return { value: {} } as never
  })
  on('session.usage', (_, e) => {
    if ((e as { breakdown?: unknown }).breakdown !== undefined) calls.breakdown++
    return { value: { startedAt: 0, context: { tokens: 300_000, window: 1_000_000 }, rateLimits: LIMITS } } as never
  })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine row</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'token-saver', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns: 100 } } as never)
    await ui.unmount()
    const pane = await $.ui.mount({ ...PANE, surface })
    await pane.unmount()
  }
  await $.turn.complete({ turnId: 't1', reason: 'end_turn', text: '', answer: '' } as never)
  // An hour and more of the band's clock ticking, the cache going cold on the way.
  await clock.advance(65 * 60_000)
  const ui = await $.ui.mount({ plugin: 'token-saver', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, bodyColumns: 100 } } as never)
  await ui.unmount()
  expect(calls).toEqual({ model: 0, fork: 0, breakdown: 0 })
})

// ---------- 0.16.0: review fixes ----------

test('a question about pushing, merging or safety keeps its full effort', async () => {
  for (const t of ['Is this safe to push?', 'Should I merge the branch?', 'Can I commit now?', 'Is the bank export correct?', 'Is it risky to revert?']) {
    expect(effortFor(t)).toBe(undefined)
  }
  // Plain questions still go low.
  expect(effortFor('What time zone is Perth in?')?.level).toBe('low')
})

test('a Haiku call is costed at about a fifth of the session model, output at five times input', async () => {
  expect(HAIKU_SHARE).toBe(0.2)
  expect(haikuCost({ input_tokens: 10_000, output_tokens: 1_000 }, 0)).toBe(3_000)
  // No usage report: the text sent stands in for the input (4 characters a token).
  expect(haikuCost(undefined, 40_000)).toBe(2_000)
  expect(haikuCost({}, 40_000)).toBe(2_000)
})

test('the router counts what Haiku cost, and takes a saving back when the full text is read after all', async ($, on) => {
  const calls = { model: 0, edits: 0 }
  const stored = cacheGuardEngine(on)
  routerEngine(on, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The all-sessions totals the mod keeps in its store.
  const savings = async () => (stored.get('totals-2') as Record<string, { count: number; tokens: number }> | undefined)?.input
  await $.tool.call({ tool: 'Read', file_path: 'C:\\notes\\project-notes.log' })
  const first = await savings()
  expect(first?.count).toBe(1)
  // Saved: the raw text less the notes; Haiku's cost (from the text sent, no usage report here) comes off.
  const raw = Math.round(BIG.length / 4)
  expect(first!.tokens).toBeLessThan(raw - Math.round((BIG.length * HAIKU_SHARE) / 4) + 1)
  expect(first!.tokens).toBeGreaterThan(0)
  // The whole file again: the full text comes back, and so does the credit.
  await $.tool.call({ tool: 'Read', file_path: 'C:\\notes\\project-notes.log' })
  const after = await savings()
  expect(after?.count).toBe(1)
  expect(after!.tokens).toBeLessThan(0)
})
