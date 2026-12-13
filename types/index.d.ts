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
}
