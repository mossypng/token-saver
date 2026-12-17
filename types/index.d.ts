/** Which savers are switched on, by id. */
export type Switches = Record<string, boolean>

/** What one saver has saved: how often it acted and the tokens it kept out. */
export type Tally = {
  count: number
  tokens: number
  estimated: number
  /** For the subagent selector and effort optimiser: uses by model or level. */
  byModel?: Record<string, number>
}

/** Savings by saver id. */
export type Savings = Record<string, Tally>

/** The effort optimiser's choice for one turn of the main conversation. */
export type EffortPlan = { turnId: string; level: 'low' | 'medium'; reason: string }

/**
 * The input router's memory: files Claude has seen only as notes (edits wait
 * for an exact read), and connector calls already condensed once (the same
 * call again returns the full result).
 */
export type Routed = { notesOnly: string[]; condensedCalls: string[] }

/** One usage window: percent used (0 to 100) and when it resets (ISO 8601). */
export type UsageWindow = { pct: number; resetsAt?: string }

/** The usage pacer's latest reading of the subscription's windows. */
export type Pace = { fiveHour?: UsageWindow; week?: UsageWindow }
declare module 'claude-code' {
  interface PluginState {
    'token-saver': {
      switches: Shaped<Switches>
      savings: Shaped<Savings>
      effortPlan: Shaped<EffortPlan | null>
      routed: Shaped<Routed>
      /** The context watch's warning: the conversation's size in tokens, or null below the mark. */
      contextWarn: Shaped<number | null>
      /** The usage pacer's latest 5-hour and weekly reading, or null off a subscription. */
      pace: Shaped<Pace | null>
      /** Counts the band's clock ticks: each one redraws the countdowns. No usage is read. */
      tick: Shaped<number>
    }
  }
  interface EngineInterface {
    /** The cache guard and keepwarm, folded in from cache-tax (0.15.0). */
    cacheTax: CacheTax
  }
}

// ---------- Cache guard and keepwarm (from cache-tax 2.5.1 by Karan Bansal, MIT) ----------

/** Where keepwarm stands: `on` while a window is open, `stopped` after it gave up, `off` otherwise. */
export type CacheTaxKeepwarm = 'on' | 'stopped' | 'off'

export type CacheTaxStatus = {
  keepwarm: CacheTaxKeepwarm
  /** Time left in the window, in ms; 0 unless `on`. */
  leftMs: number
  /** The /keepwarm always switch. */
  always: boolean
  /** The always window in ms (six hours unless /keepwarm always <window> set another), or null while always is off. */
  alwaysMs: number | null
  /** The "Auto keepwarm" option: whether a paid cold write arms keepwarm by itself. */
  autoWarm: boolean
  /** What a cold send does: `refuse` asks first (refuse once where nobody can answer), `warn` shows the price and sends. */
  guard: 'refuse' | 'warn'
  /** Under `refuse`, the dollar floor below which a cold send goes through with its price shown; null for none. */
  guardFloorUsd: number | null
  /** Under `/cache-tax guard limits`, its settings; null in every other mode. */
  guardLimits: { reservePercent: number; ceilingUsd: number; fableAndMythos: boolean } | null
  /**
   * Whether the cache is cold now, or null before the first turn or after compaction. An estimate from the
   * one-hour clock since the last request, not a check of the server's cache: show it as one.
   */
  cold: boolean | null
  /** Why keepwarm stopped, when it did. */
  stopped: string | null
  /** Cold writes this session. */
  coldWrites: number
  /** Whether this open window is waiting for a new turn after reaching its ping budget. */
  pingSkipped: boolean
  /** Observed ping cost in this idle break; null if a receipt had no price row. Resets on a main turn. */
  idlePingUsd: number | null
  /** token-saver: the context a cold send would write again, in tokens; null before the first turn or after compaction. */
  contextTokens: number | null
}

export type CacheTax = {
  /** The state as /cache-tax reads it, at this moment. */
  status: () => Promise<CacheTaxStatus>
}
