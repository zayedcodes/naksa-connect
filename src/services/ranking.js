// Ranks candidates by votes. Equal votes share a rank ("1, 1, 3"); we deliberately do NOT
// invent a tie-break rule - the association must decide that.
function rankCandidates(tallies) {
  const sorted = [...tallies].sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row.votes !== sorted[i - 1].votes) rank = i + 1;
    const tied = tallies.filter((t) => t.votes === row.votes).length > 1;
    return { ...row, rank, tied };
  });
}
module.exports = { rankCandidates };
