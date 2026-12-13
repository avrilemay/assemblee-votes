// "who votes like whom" as a circle, full screen: MPs sorted by bloc then group, name along the radius
// (lab of session 4), one ring per group + per bloc, lines bundled along the hierarchy
// bloc, group, deputy (lecture 7, slides 34-36, Holten 2006). mouse wheel to zoom + read names
// d.blocs + d.groupes give the order, d.nuance(groupe) the color, on.clic(id, element) called on click

const DISPERSES = ["LIOT", "NI"]; //very scattered, lots of lines between blocs bc of them, can be left out
const SORTES = {groupe: "within a group", bloc: "between groups of a bloc", hors: "between blocs"};

function creerCercle(d, on) {
  const svg = d3.select("#cercle");
  const zoome = svg.append("g"), g = zoome.append("g");
  const degrades = svg.append("defs"), gLiens = g.append("g"), gPoints = g.append("g"), gNoms = g.append("g"), gAnneaux = g.append("g");
  const bulle = d3.select("#bulle-cercle"); // above circle now, in the svg it got cut on the right
  const ligne = d3.lineRadial().curve(d3.curveBundle.beta(0.85)).radius(f => f.y).angle(f => f.x);
  const zoom = d3.zoom().scaleExtent([1, 8]).on("zoom", ev => zoome.attr("transform", ev.transform));
  svg.call(zoom).on("dblclick.zoom", null);
  let e = null, feuille, liens = [], choisi = null, montrees = new Set(Object.keys(SORTES));
  let nbProches = 5, disperses = true;  // each deputy linked to its 5 closest (slider 1 to 15), LIOT + NI included
  let horsGroupe = false; // test 21/11: closest ones only taken outside own group (?hors)

  // closest ones for each sure deputy (>= 20 votes on teh topic), no duplicates
  function voisins() {
    const n = e.noeuds.length, faits = new Map();
    e.noeuds.forEach((p, i) => {
      if (!p.sur) return;
      d3.range(n).filter(j => j !== i && e.noeuds[j].sur && e.accord(i, j) >= 0 && !(horsGroupe && e.noeuds[j].group === p.group))
        .sort((a, b) => e.accord(i, b) - e.accord(i, a)).slice(0, nbProches)
        .forEach(j => faits.set(Math.min(i, j) + "-" + Math.max(i, j), [Math.min(i, j), Math.max(i, j)]));
    });
    return [...faits.values()];
  }
  const sorte = ([i, j]) => {
    const a = e.noeuds[i], b = e.noeuds[j];
    return a.group === b.group ? "groupe" : a.bloc === b.bloc ? "bloc" : "hors";
  };
  const nom = p => `${p.first_name[0]}. ${p.last_name.replace(/ \(.*\)$/, "")}`;  // w/o the bit in parenthesis
  const alpha = (u, v) => u.p.last_name.localeCompare(v.p.last_name, "fr") || u.p.first_name.localeCompare(v.p.first_name, "fr");
  const teinte = i => d.blocs.find(b => b[0] === e.noeuds[i].bloc)[2];
  const point = f => [f.y * Math.sin(f.x), -f.y * Math.cos(f.x)]; //same as d3.lineRadial

  // redrawn on each topic change
  function dessiner(etat) {
    if (!(e = etat)) return;
    const {width: W, height: H} = svg.node().getBoundingClientRect();
    svg.attr("viewBox", [0, 0, W, H]);
    zoom.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]]);
    // room around: names (approx 15 % of radius)then the rings. never negative (tiny svg on load)
    const R = Math.max(1, (Math.min(W, H) / 2 - 50) / 1.15);
    g.attr("transform", `translate(${W / 2},${H / 2})`);

    const parGroupe = d3.group(e.noeuds.map((p, i) => ({p, i})), u => u.p.group);
    const racine = d3.hierarchy({children: d.blocs
      .map(([b]) => ({bloc: b, children: d.groupes.filter(x => parGroupe.has(x) && parGroupe.get(x)[0].p.bloc === b)
        .map(x => ({groupe: x, children: parGroupe.get(x).sort(alpha)}))}))  // by last name then first name inside group
      .filter(b => b.children.length)});
    d3.cluster().size([2 * Math.PI, R]).separation((a, b) => a.parent === b.parent ? 1 : 4)(racine);
    // last bloc (others) at the bottom: left on the left, right on the right, like in the hemicyle
    const decale = Math.PI - d3.mean(racine.children[racine.children.length - 1].leaves(), l => l.x);
    racine.each(f => f.x += decale);
    feuille = new Map(racine.leaves().map(l => [l.data.i, l]));
    const pas = racine.leaves()[1].x - racine.leaves()[0].x, police = Math.min(9, R * pas * 0.95); // gap between two neighbours
    const tourne = (l, r) => `rotate(${l.x * 180 / Math.PI - 90}) translate(${r},0)`;

    gPoints.selectAll("circle").data(racine.leaves(), l => l.data.p.id).join(
      en => en.append("circle")
        .on("mouseover", (ev, l) => survol(l.data))
        .on("mouseout", () => survol(null))
        .on("click", (ev, l) => on.clic(l.data.p.district_id, ev.currentTarget)))
      .attr("transform", l => tourne(l, l.y)).attr("r", l => (l.data.p.sur ? 1 : 0.6) * Math.min(2.6, R * pas / 2.2))
      .classed("incertain", l => !l.data.p.sur)
      .attr("fill", l => l.data.p.sur ? d.nuance(l.data.p.group) : "#fff");

    // names along radius, flipped on left half so they read left to right
    const droite = l => Math.sin(l.x) >= 0;
    const noms = gNoms.selectAll("text").data(racine.leaves(), l => l.data.p.id).join("text")
      .attr("transform", l => tourne(l, l.y + 5) + (droite(l) ? "" : " rotate(180)"))
      .attr("text-anchor", l => droite(l) ? "start" : "end").attr("dy", "0.31em").style("font-size", police + "px")
      .style("fill", l => d3.color(d.nuance(l.data.p.group)).darker(0.6))
      .text(l => nom(l.data.p));

    // thin rings right after longest name: groups (nuance) then blocs (teinte), w/ their name along the circle
    const r0 = R + 5 + d3.max(noms.nodes(), t => t.getComputedTextLength()) + 6;
    const bord = f => [d3.min(f.leaves(), l => l.x) - pas / 2, d3.max(f.leaves(), l => l.x) + pas / 2];
    const bas = f => Math.cos(d3.mean(bord(f))) < 0;
    const anneau = (f, a, b) => d3.arc()({innerRadius: a, outerRadius: b, startAngle: bord(f)[0], endAngle: bord(f)[1]});
    //arc to write a name on, in reading direction at top + bottom
    const chemin = (f, r) => {
      const [a0, a1] = bord(f), p = a => [r * Math.sin(a), -r * Math.cos(a)];
      const [x0, y0] = p(bas(f) ? a1 : a0), [x1, y1] = p(bas(f) ? a0 : a1);
      return `M${x0},${y0}A${r},${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} ${bas(f) ? 0 : 1} ${x1},${y1}`;
    };
    gAnneaux.html("");
    const ep = 0.6;  // same thickness as bloc lines in matrix
    [[racine.descendants().filter(f => f.data.groupe), r0, 9, "groupe", f => d.nuance(f.data.groupe)],
     [racine.children, r0 + 22, 12, "bloc", f => d.blocs.find(b => b[0] === f.data.bloc)[2]]]
      .forEach(([fs, r, taille, cls, couleur]) => {
        const a = gAnneaux.append("g").attr("class", cls);
        a.selectAll("path.anneau").data(fs).join("path").attr("class", "anneau").attr("d", f => anneau(f, r, r + ep)).attr("fill", couleur);
        a.selectAll("path.chemin").data(fs).join("path").attr("class", "chemin").attr("id", (f, k) => `${cls}-${k}`)
          .attr("d", f => chemin(f, r + ep + 3 + (bas(f) ? taille - 1 : 0)));
        a.selectAll("text").data(fs).join("text").style("font-size", taille + "px")
          .style("fill", f => d3.color(couleur(f)).darker(0.6))
          .append("textPath").attr("href", (f, k) => `#${cls}-${k}`).attr("startOffset", "50%").attr("text-anchor", "middle")
          .text(f => f.data.groupe || d.blocs.find(b => b[0] === f.data.bloc)[1]);
      });
    tracer();
  }

  // the lines, also redone when nb of closest changes. between groups or blocs: gradient from one color to the other,
  // drawn from one end of the line to the other in the lines cordinate system (so it follows zoom)
  function tracer() {
    liens = voisins();
    const cle = ([i, j]) => i + "-" + j;
    const bout = (l, n) => sorte(l) === "hors" ? teinte(n) : d.nuance(e.noeuds[n].group);
    degrades.selectAll("linearGradient").data(liens.filter(l => sorte(l) !== "groupe"), cle).join(en => {
      const s = en.append("linearGradient").attr("gradientUnits", "userSpaceOnUse");
      s.append("stop").attr("offset", 0); s.append("stop").attr("offset", 1);
      return s;
    })
      .attr("id", l => "degrade-" + cle(l))
      .each(function (l) {
        const [i, j] = l, [x1, y1] = point(feuille.get(i)), [x2, y2] = point(feuille.get(j));
        d3.select(this).attr("x1", x1).attr("y1", y1).attr("x2", x2).attr("y2", y2)
          .selectAll("stop").attr("stop-color", (_, k) => bout(l, k ? j : i));
      });
    gLiens.selectAll("path").data(liens, cle).join("path")
      .attr("d", ([i, j]) => ligne(feuille.get(i).path(feuille.get(j))))
      .attr("class", l => sorte(l))
      .attr("stroke", l => sorte(l) === "groupe" ? null : `url(#degrade-${cle(l)})`);
    montrer();
    surligner();
  }

  function survol(u) {
    if (!u) return bulle.text("");
    const c = e.noeuds.findIndex(p => p.id === choisi), v = c >= 0 && u.i !== c ? e.accord(c, u.i) : null;
    bulle.text(`${u.p.first_name} ${u.p.last_name}, ${nomLong(u.p.group)} · ${u.p.votes} votes on this topic` +
               (v === null ? "" : v >= 0 ? ` · votes like the selected deputy ${Math.round(v / 10)} % of the time` : " · too few votes in common"));
  }

  // checked kinds of lines, w/ or w/o LIOT + non-attached
  function montrer() {
    const garde = l => montrees.has(sorte(l)) && (disperses || !l.some(i => DISPERSES.includes(e.noeuds[i].group)));
    gLiens.selectAll("path").attr("display", l => garde(l) ? null : "none");
  }

  // selected deputy: his lines in dark, other deputies fades depending on agreement w/ him
  function surligner() {
    if (!feuille) return;
    const c = e.noeuds.findIndex(p => p.id === choisi);
    const opacite = l => {
      if (c < 0 || l.data.i === c) return 1;
      const v = e.accord(c, l.data.i);
      return v < 0 ? 0.08 : 0.08 + 0.92 * Math.max(0, (v / 1000 - 0.2) / 0.8);
    };
    gPoints.selectAll("circle").classed("choisi", l => l.data.i === c).attr("opacity", opacite);
    gNoms.selectAll("text").classed("choisi", l => l.data.i === c).attr("opacity", opacite);
    gLiens.selectAll("path").classed("du-choisi", ([i, j]) => i === c || j === c).classed("efface", ([i, j]) => c >= 0 && i !== c && j !== c);
    gLiens.selectAll("path.du-choisi").raise();
  }

  return {
    dessiner,
    selectionner(id) { choisi = id; surligner(); },
    traits(sortes, avecDisperses) { montrees = new Set(sortes); disperses = avecDisperses; montrer(); },
    proches(k) { nbProches = k; if (e) tracer(); },
    horsGroupe(v) { horsGroupe = v; if (e) tracer(); },
  };
}
