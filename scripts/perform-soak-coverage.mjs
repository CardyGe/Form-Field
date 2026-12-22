// Self-contained so the exact same reducer can run in Node tests and the wall.
export function createCoverage(scenes, dwellMs) {
  const epochs = [];
  let active = null;
  function advance(now) {
    if (!active || active.row === null) return;
    if (now - active.since >= dwellMs && !active.covered.includes(active.row)) active.covered.push(active.row);
    if (active.covered.length === scenes && active.firstPassEndsAt === null) active.firstPassEndsAt = active.since + dwellMs;
  }
  return {
    start(now) { if (active) this.end(now); active = { epoch: epochs.length + 1, startedAt: now, endedAt: null, row: null, since: now, covered: [], firstPassEndsAt: null }; epochs.push(active); },
    end(now) { advance(now); if (active) active.endedAt = now; active = null; },
    land(row, now) { advance(now); if (!active || row === active.row) return; active.row = row; active.since = now; },
    snapshot(now) { advance(now); return epochs.map(e => ({ ...e, covered: [...e.covered], missing: Array.from({ length: scenes }, (_, i) => i).filter(i => !e.covered.includes(i)), postPassObservationMs: e.firstPassEndsAt === null ? 0 : Math.max(0, (e.endedAt ?? now) - e.firstPassEndsAt) })); },
  };
}

export function stallAssessment(epochs, stalls, firstLimit = 500) {
  const complete = epochs.filter(e => e.firstPassEndsAt !== null);
  const observed = complete.reduce((n, e) => n + e.postPassObservationMs, 0);
  const first = stalls.filter(s => s.lifecycle !== 'beforeStart' && s.firstPass);
  const later = stalls.filter(s => s.lifecycle !== 'beforeStart' && !s.firstPass);
  return { postPassObservationMs: observed, firstPassStallsWithinLimit: complete.length ? first.every(s => s.ms <= firstLimit) : null, noStallsAfterFirstPass: observed > 0 ? later.length === 0 : null, assessment: !complete.length ? 'insufficient scene coverage in one show epoch' : observed <= 0 ? 'no post-pass observation' : 'assessed' };
}
