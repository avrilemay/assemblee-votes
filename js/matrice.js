// "who votes like whom" by group: lower half of matrix (symetric anyway), one cell per pair of groups,
// circle w/ area proportionnal to median agreement of their deputies, + the number
// (lecture 8: matrix to explore slide 8, aggregating cells slide 10)
// d.blocs: [key, name, color], d.groupes: the order left to right, d.bloc(groupe) + d.nuance(groupe)

const TRAIT = 0.6;  // thin bloc lines, same thickness as circle rings

function creerMatrice(d) {
  const svg = d3.select("#matrice");
  const g = svg.append("g");
  // hover text goes in the empty half of the triangle (top right), never on cells or names
  const fo = g.append("foreignObject").attr("class", "bulle"), bulle = fo.append("xhtml:div");
  const dessus = d3.select("#bulle-matrice");  //narrow window, no room in triangle -> above matrix
  let place = null;
  function montrer(lignes) {
    if (!lignes) { bulle.text(""); dessus.text(""); return; }
    bulle.text(lignes.join("\n")).style("width", "max-content");
    const {pos, c, haut, droite} = place;
    const touche = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const obstacles = g.selectAll("text.colonne, g.case rect").nodes().map(e => e.getBoundingClientRect());
    // agaisnt right edge. too wide -> wraps, starts right of slanted name of column j (j grows untill it fits)
    fo.attr("x", 0).attr("y", 0).attr("width", 2000).attr("height", 1000);
    const large = bulle.node().getBoundingClientRect().width + 2, haut0 = 6 - haut;
    const libre = y => { fo.attr("y", y); return !obstacles.some(o => touche(o, bulle.node().getBoundingClientRect())); };
    for (let j = 1; j < place.k; j++) {
      const w = Math.min(large, droite - (pos(j) + c / 2 + 4));
      bulle.style("width", w + "px");
      fo.attr("x", droite - w).attr("width", w).attr("height", bulle.node().getBoundingClientRect().height + 2);
      if (!libre(haut0)) continue;
      // lowest free place then half way = middle of the empty triangle
      let bas = haut0, fin = pos(place.k - 1);
      while (fin - bas > 2) { const y = (bas + fin) / 2; if (libre(y)) bas = y; else fin = y; }
      return fo.attr("y", Math.round((haut0 + bas) / 2));
    }
    bulle.text(""); dessus.text(lignes.join("\n"));
  }
  const gris = d3.scaleSequential(d3.interpolateGreys).domain([0, 1300]);

  // redrawn at every topic change
  function dessiner(e) {
    if (!e) return;
    const {width: W, height: H} = svg.node().getBoundingClientRect();
    svg.attr("viewBox", [0, 0, W, H]);

    // all known pairs (min 20 votes in comon), sorted by pair of groups
    const groupes = d.groupes.filter(x => e.noeuds.some(p => p.group === x)), k = groupes.length;
    const rang = new Map(groupes.map((x, a) => [x, a])), paires = d3.range(k * k).map(() => []);
    const n = e.noeuds.length, rangs = e.noeuds.map(p => rang.get(p.group));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const v = e.accord(i, j);
      if (v < 0) continue;
      const a = Math.max(rangs[i], rangs[j]), b = Math.min(rangs[i], rangs[j]);
      paires[a * k + b].push(v);
    }
    const cases = paires.map((l, u) => ({a: Math.floor(u / k), b: u % k, med: d3.median(l), nb: l.length})).filter(u => u.b <= u.a);

    // small gap between blocs, lines in middle of a pixel so they all gets same thickness
    const ECART = 6, blocs = d.blocs.filter(b => groupes.some(x => d.bloc(x) === b[0]));
    const nb = new Map(blocs.map((b, i) => [b[0], i]));
    const m = 70, c = Math.floor(Math.min(46, (Math.min(W, H) - m - 30 - ECART * (blocs.length - 1)) / k));
    const pos = a => a * c + nb.get(d.bloc(groupes[a])) * ECART, cote = pos(k - 1) + c;
    const tx = Math.round((W - m - cote) / 2 + m), ty = Math.round((H - m - cote) / 2 + m / 2);
    g.attr("transform", `translate(${tx},${ty})`);
    place = {pos, c, k, haut: ty, droite: W - tx - 6};

    const cs = g.selectAll("g.case").data(cases, u => u.a + "-" + u.b).join(en => {
      const s = en.append("g").attr("class", "case")
        // full names are long -> one line per group then the value
        .on("mouseover", (ev, u) => montrer(u.a === u.b ? [nomLong(groupes[u.a]) + " with each other", `median agreement ${Math.round(u.med / 10)} % (${u.nb} pairs)`]
            : [nomLong(groupes[u.a]), "and " + nomLong(groupes[u.b]), `median agreement ${Math.round(u.med / 10)} % (${u.nb} pairs)`]))
        .on("mouseout", () => montrer(null));
      s.append("rect"); s.append("circle"); s.append("text");
      return s;
    });
    cs.attr("transform", u => `translate(${pos(u.b)},${pos(u.a)})`);
    cs.select("rect").attr("width", c - 1).attr("height", c - 1).attr("fill", "#f6f6f6");
    cs.select("circle").attr("cx", c / 2).attr("cy", c / 2).attr("r", u => u.nb ? (c / 2 - 2) * Math.sqrt(u.med / 1000) : 0).attr("fill", u => gris(u.med));
    cs.select("text").attr("x", c / 2).attr("y", c / 2 + 4).attr("text-anchor", "middle")
      .style("fill", u => u.med > 650 ? "#fff" : "#222").text(u => u.nb ? Math.round(u.med / 10) : "");

    // very thin line in bloc color, on the left + under last row
    const traits = blocs.flatMap(([b, , col]) => {
      const as = d3.range(k).filter(a => d.bloc(groupes[a]) === b), a0 = pos(as[0]), a1 = pos(as[as.length - 1]) + c - 1;
      return [{col, x1: -4.5, x2: -4.5, y1: a0, y2: a1}, {col, x1: a0, x2: a1, y1: cote + 3.5, y2: cote + 3.5}];
    });
    g.selectAll("line.bloc").data(traits).join("line").attr("class", "bloc")
      .attr("x1", t => t.x1).attr("x2", t => t.x2).attr("y1", t => t.y1).attr("y2", t => t.y2).attr("stroke", t => t.col).attr("stroke-width", TRAIT);

    //group names in their color: on the left,and slanted above diagonal
    const fonce = x => d3.color(d.nuance(x)).darker(0.6);
    g.selectAll("text.ligne").data(groupes).join("text").attr("class", "ligne")
      .attr("x", -9).attr("y", (x, a) => pos(a) + c / 2 + 4).attr("text-anchor", "end").style("fill", fonce).text(x => x);
    g.selectAll("text.colonne").data(groupes).join("text").attr("class", "colonne")
      .attr("transform", (x, a) => `translate(${pos(a) + c / 2},${pos(a) - 5}) rotate(-50)`).style("fill", fonce).text(x => x);
  }

  return {dessiner};
}
