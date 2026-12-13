// agreement between deputies
// under MIN_VOTES = uncertain

const MIN_VOTES = 20;

function creerAccords(d) {
  const fichiers = new Map();
  const charger = theme => {
    if (!fichiers.has(theme)) fichiers.set(theme, d3.json(`${DATA}agreement/${theme}.json`));
    return fichiers.get(theme);
  };
  let A, n, noeuds;

  const accord = (i, j) => {
    if (i === j) return 1000;
    if (i > j) [i, j] = [j, i];
    return A.values[i * n - i * (i + 1) / 2 + j - i - 1];
  };

  async function montrer(theme) {
    A = await charger(theme);
    n = A.deputies.length;
    noeuds = A.deputies.map((id, i) => ({id, ...d.depute(id), votes: A.votes[i], sur: A.votes[i] >= MIN_VOTES}));
  }

  return {
    montrer,
    etat: () => noeuds && {noeuds, accord},
  };
}
