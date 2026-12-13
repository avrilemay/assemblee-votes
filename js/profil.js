// the district among the 577 on its INSEE indicators: grey density per indicator (Epanechnikov kernel, lab 4,
// lecture 4, slides 15-17), national median = grey line,district = thin colored line,
// counted share colored under the curve + short sentence in grey on the right
// value written on the opposite side of the median so it doesnt cross it

const INDICATEURS = [["median_income", "Median income (€)"], ["poverty_rate", "Poverty rate (%)"], ["unemployment", "Unemployment (%)"],
                     ["higher_education", "University degree (%)"], ["executives", "Managers (%)"], ["workers", "Manual workers (%)"],
                     ["median_age", "Median age"], ["homeowners", "Homeowners (%)"], ["urban_population", "Urban population (%)"],
                     ["turnout_round1", "Turnout, 1st round (%)"]];

const epanechnikov = k => v => Math.abs(v /= k) <= 1 ? 0.75 * (1 - v * v) / k : 0;
const densite = (noyau, X, V) => X.map(x => [x, d3.mean(V, v => noyau(x - v))]);

function creerProfil(circos) {
  const svg = d3.select("#comparaison"), LIGNE = 56, HAUT = 24; // height of a row + of its curve
  const nombre = v => v === "" || v === undefined ? null : +v;
  const parId = new Map(circos.map(c => [c.district_id, c]));
  // sorted values + curve per indicator, computed once. width taken at draw time
  const lignes = INDICATEURS.map(([col, nom]) => {
    const vals = circos.map(c => nombre(c[col])).filter(v => v !== null && !isNaN(v)).sort(d3.ascending);
    const dom = d3.scaleLinear().domain(d3.extent(vals)).nice().domain(), noyau = epanechnikov((dom[1] - dom[0]) / 12);
    return {col, nom, vals, dom, noyau, courbe: densite(noyau, d3.ticks(dom[0], dom[1], 80), vals), med: d3.median(vals)};
  });

  // the sentense: bigger share, below or above
  function rang(l, v) {
    const n = l.vals.length, dessous = l.vals.filter(u => u < v).length / n, dessus = l.vals.filter(u => u > v).length / n;
    if (v === null || isNaN(v)) return {phrase: "no data", cote: null};
    if (!dessus) return {phrase: "highest", cote: null};
    if (!dessous) return {phrase: "lowest", cote: null};
    return dessous >= dessus ? {phrase: `higher than ${Math.round(100 * dessous)} %`, cote: "gauche"}
                             : {phrase: `lower than ${Math.round(100 * dessus)} %`, cote: "droite"};
  }

  //couleur = color of deputy's group
  function montrer(id, couleur) {
    const c = parId.get(id);
    svg.html("");
    if (!c) return;
    const W = svg.node().getBoundingClientRect().width, D = Math.min(120, Math.round(0.3 * W));
    svg.attr("viewBox", [0, 0, W, lignes.length * LIGNE + 4]).attr("height", lignes.length * LIGNE + 4);
    lignes.forEach((l, i) => {
      const v = nombre(c[l.col]), y = i * LIGNE + LIGNE - 4, {phrase, cote} = rang(l, v);
      const x = d3.scaleLinear().domain(l.dom).range([4, W - D]), h = d3.scaleLinear().domain([0, d3.max(l.courbe, u => u[1])]).range([0, HAUT]);
      const aire = d3.area().curve(d3.curveBasis).x(u => x(u[0])).y0(y).y1(u => y - h(u[1]));
      const g = svg.append("g");
      g.append("text").attr("x", 4).attr("y", y - HAUT - 5).text(l.nom);
      g.append("path").attr("d", aire(l.courbe)).attr("fill", "#e4e4e4");
      g.append("line").attr("x1", 4).attr("x2", W - D).attr("y1", y).attr("y2", y).attr("stroke", "#ccc");
      if (cote) {
        const part = l.courbe.filter(u => cote === "gauche" ? u[0] <= v : u[0] >= v);
        part.splice(cote === "gauche" ? part.length : 0, 0, densite(l.noyau, [v], l.vals)[0]);
        g.append("path").attr("d", aire(part)).attr("fill", couleur).attr("fill-opacity", 0.3);
      }
      const mediane = g.append("line").attr("x1", x(l.med)).attr("x2", x(l.med)).attr("y1", y).attr("y2", y - HAUT).attr("stroke", "#999");
      if (v !== null && !isNaN(v)) {
        g.append("line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", y + 2).attr("y2", y - HAUT - 1).attr("stroke", couleur).attr("stroke-width", 1);
        // on the oposite side of the median, if it go out of the frame -> other side + median stops under it
        const t = g.append("text").attr("y", y - HAUT + 8).text(d3.format(",.3~r")(v));
        const w = t.node().getComputedTextLength();
        let droite = v >= l.med;
        if (droite && x(v) + 4 + w > W - D) droite = false;
        if (!droite && x(v) - 4 - w < 4) droite = true;
        t.attr("x", x(v) + (droite ? 4 : -4)).attr("text-anchor", droite ? "start" : "end");
        const [a, b] = droite ? [x(v), x(v) + 4 + w] : [x(v) - 4 - w, x(v)];
        if (x(l.med) >= a - 2 && x(l.med) <= b + 2) mediane.attr("y2", y - HAUT + 11);
      }
      g.append("text").attr("class", "phrase").attr("x", W - D + 8).attr("y", y - 4).text(phrase);
    });
  }

  return {montrer};
}
