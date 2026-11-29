const { strategyFor, DEFAULT_DELAY_MS } = require('../src/patterns/resultVisibility');

const finalizedAt = new Date('2026-01-01T10:00:00Z');
const closed = { state: 'CLOSED', finalizedAt };
const at = (ms) => new Date(finalizedAt.getTime() + ms);

describe('Result visibility strategies', () => {
  test('LIVE shows provisional totals while voting is open', () => {
    expect(strategyFor('LIVE').evaluate({ state: 'OPEN' })).toEqual({ visible: true, provisional: true });
  });
  test('LIVE hides results in draft', () => {
    expect(strategyFor('LIVE').evaluate({ state: 'DRAFT' }).visible).toBe(false);
  });
  test('LIVE after finalization is final, not provisional', () => {
    expect(strategyFor('LIVE').evaluate(closed)).toEqual({ visible: true, provisional: false });
  });
  test('DELAYED hides results while voting is open', () => {
    expect(strategyFor('DELAYED').evaluate({ state: 'OPEN' }).visible).toBe(false);
  });
  test('DELAYED hides results until five minutes after finalization', () => {
    const s = strategyFor('DELAYED');
    expect(s.evaluate(closed, at(DEFAULT_DELAY_MS - 1)).visible).toBe(false);
    expect(s.evaluate(closed, at(DEFAULT_DELAY_MS)).visible).toBe(true);
  });
  test('DELAYED stays hidden if the count was never finalized', () => {
    expect(strategyFor('DELAYED').evaluate({ state: 'CLOSED', finalizedAt: null }, at(10 * DEFAULT_DELAY_MS)).visible).toBe(false);
  });
  test('unknown mode is rejected', () => {
    expect(() => strategyFor('SECRET')).toThrow('Unknown result mode');
  });
});
