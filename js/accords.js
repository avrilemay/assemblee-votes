// vote agreement betwen deputies, all votes or one topic
// deputy w/ less votes than MIN_VOTES on the topic = "uncertain" (hollow dot in circle, no lines)
// d.depute(id) gives the deputies.csv row

const MIN_VOTES = 20;

function creerAccords(d) {
  const fichiers = new Map(); // topic -> promise of the agreement file
  const charger = theme => {
    if (!fichiers.has(theme)) fichiers.set(theme, d3.json(`${DATA}agreement/${theme}.json`));
    return fichiers.get(theme);
  };
  let A, n, noeuds;

  // agreement per mille of 2 deputies (indices), -1 if to few votes in common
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
    // for circle + matrix:the topic's deputies and their agrement
    etat: () => noeuds && {noeuds, accord},
  };
}
