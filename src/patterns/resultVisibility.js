// STRATEGY pattern (behavioral): the CEC picks LIVE or DELAYED result visibility.
// Each strategy answers one question: "may members see the results right now?"
const DEFAULT_DELAY_MS = 5 * 60 * 1000; // five minutes after finalization

class LiveResultsStrategy {
  evaluate(election) {
    if (election.state === 'DRAFT') return { visible: false, provisional: false };
    // While voting is open, or before the count is verified, totals are provisional.
    return { visible: true, provisional: election.state === 'OPEN' || !election.finalizedAt };
  }
}

class DelayedResultsStrategy {
  constructor(delayMs = DEFAULT_DELAY_MS) { this.delayMs = delayMs; }
  evaluate(election, now = new Date()) {
    if (election.state !== 'CLOSED' || !election.finalizedAt) {
      return { visible: false, provisional: false };
    }
    const elapsed = now.getTime() - new Date(election.finalizedAt).getTime();
    return { visible: elapsed >= this.delayMs, provisional: false };
  }
}

function strategyFor(mode, delayMs) {
  if (mode === 'LIVE') return new LiveResultsStrategy();
  if (mode === 'DELAYED') return new DelayedResultsStrategy(delayMs);
  throw new Error(`Unknown result mode: ${mode}`);
}

module.exports = { LiveResultsStrategy, DelayedResultsStrategy, strategyFor, DEFAULT_DELAY_MS };
