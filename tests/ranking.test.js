const { rankCandidates } = require('../src/services/ranking');

describe('rankCandidates', () => {
  test('orders by votes, highest first', () => {
    const r = rankCandidates([{ name: 'B', votes: 112 }, { name: 'A', votes: 145 }, { name: 'C', votes: 76 }]);
    expect(r.map((x) => [x.name, x.rank])).toEqual([['A', 1], ['B', 2], ['C', 3]]);
  });
  test('ties share a rank and are flagged, with no invented tie-break', () => {
    const r = rankCandidates([{ name: 'A', votes: 10 }, { name: 'B', votes: 10 }, { name: 'C', votes: 4 }]);
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(r[0].tied).toBe(true);
    expect(r[2].tied).toBe(false);
  });
  test('handles an election with no candidates', () => {
    expect(rankCandidates([])).toEqual([]);
  });
});
