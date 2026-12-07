// Keep only the newest waiting edit; never let a slow earlier write overtake it.
export function latestSaver({ write, saved, failed, current = () => true, delay = 2500 }) {
  let pending = null, running = null, timer;
  async function flush() {
    clearTimeout(timer);
    if (running) return running;
    running = (async () => {
      while (pending) {
        const task = pending;
        pending = null;
        if (!current(task)) continue;
        try {
          await write(task);
          if (current(task)) saved(task);
        } catch (error) {
          if (current(task)) failed(task, error);
        }
      }
    })().finally(() => { running = null; });
    return running;
  }
  return {
    schedule(task) {
      pending = task;
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel() { clearTimeout(timer); pending = null; }
  };
}

// Zero percentages encode an ordered ballot without inventing polling estimates.
// The stable order, not a percentage, is used by scoring and the players' podium.
export const orderedBallot = top => top.map(choice => ({ id:choice.id, pct:0 }));
export function completePrediction(g, candidates) {
  return Boolean(g && candidates[g.pres] && Array.isArray(g.top) && g.top.length === 5
    && g.top.every(t => candidates[t.id]) && new Set(g.top.map(t => t.id)).size === 5
    && g.top.slice(0,2).some(t => t.id === g.pres)
    && Number.isFinite(g.win) && g.win >= 50 && g.win <= 90);
}
