// entry map: mainland France (zoomable) + a strip for overseas depts
// map take the size of its box in the page, redrawn when window changes
// two views : the map, and the cartogram w/ one square per seat (577), all same size bc each seat = one vote
// colour: deputy's group in both views (d.couleur)
// on.survol(id) + on.clic(id, element) get called by the map

const NOMS_COURTS = {"971": "Guadeloupe", "972": "Martinique", "973": "French Guiana", "974": "Réunion", "975": "St Pierre and M.", "976": "Mayotte",
                     "977": "St Barth. & St M.", "986": "Wallis and Futuna", "987": "Polynesia", "988": "New Caledonia", "099": "French abroad"};

function creerCarte(d, on) {
  const svg = d3.select("#carte");
  const metro = d.contours.features.filter(f => f.properties.mainland);
  const proj = d3.geoConicConformal().parallels([44, 49]).rotate([-3, 0]);
  const path = d3.geoPath(proj);
  const elements = new Map();  // district_id -> clickable svg element on the map
  let W, H, carto = false; //carto = squares view
  let noms;  // overseas names in cartogram

  // hatching for vacant seats
  svg.append("defs").append("pattern").attr("id", "hachures").attr("patternUnits", "userSpaceOnUse").attr("width", 4).attr("height", 4)
    .attr("patternTransform", "rotate(45)").call(p => { p.append("rect").attr("width", 4).attr("height", 4).attr("fill", "#fff");
                                                         p.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 4).attr("stroke", "#888").attr("stroke-width", 1.5); });
  const g = svg.append("g");
  const circos = g.append("g").selectAll("path").data(metro).join("path").attr("class", "circo")
    .each(function (f) { elements.set(f.properties.district_id, this); });
  const deps = g.append("g");
  const lignes = deps.selectAll("path").data(d.departements.features.filter(f => !f.properties.code.startsWith("97"))).join("path")
    .attr("class", "departement");

  // cartogram: one square per seat
  const gCarto = g.append("g").attr("class", "cartogramme").attr("display", "none");
  const gNoms = gCarto.append("g");
  const sieges = d.ids.map(id => ({id, dep: id.split("-")[0], f: metro.find(f => f.properties.district_id === id)}));
  const popMoyenne = d3.mean(sieges, s => d.population(s.id));
  const carresParId = new Map();
  const carres = gCarto.append("g").selectAll("rect").data(sieges).join("rect").attr("class", "circo carre")
    .each(function (s) { carresParId.set(s.id, this); });
  const villes = svg.append("g").attr("class", "villes");
  let choisie = null;  // clicked constituency : its 2 biggest towns in bold

  // inset top left: Paris + inner suburbs at bigger scale, hidden when zooming
  const PETITE_COURONNE = /^(75|92|93|94)-/;
  const proche = metro.filter(f => PETITE_COURONNE.test(f.properties.district_id));
  const encart = svg.append("g").attr("class", "encart");
  encart.append("rect").attr("class", "cadre").attr("x", 10).attr("y", 10).attr("width", 180).attr("height", 165);
  const pe = d3.geoConicConformal().parallels([44, 49]).rotate([-3, 0]).fitExtent([[16, 16], [184, 156]], {type: "FeatureCollection", features: proche});
  const enfants = encart.append("g").selectAll("path").data(proche).join("path").attr("class", "circo").attr("d", d3.geoPath(pe));
  encart.append("text").attr("x", 14).attr("y", 170).text("Paris and inner suburbs");

  // strip: overseas depts, constituencies w/o outline found by name
  const bande = d3.select("#bande");
  bande.append("text").attr("x", 8).attr("y", 16).text("Overseas");
  d3.groups(d.contours.features.filter(f => !f.properties.mainland), f => f.properties.department).forEach(([nom, fs], i) => {
    const x = 8 + i * 92, y = 22, c = bande.append("g");
    c.append("rect").attr("class", "cadre").attr("x", x).attr("y", y).attr("width", 86).attr("height", 76);
    const p = d3.geoMercator().fitExtent([[x + 4, y + 4], [x + 82, y + 62]], {type: "FeatureCollection", features: fs});
    c.selectAll("path").data(fs).join("path").attr("class", "circo").attr("d", d3.geoPath(p))
      .each(function (f) { elements.set(f.properties.district_id, this); });
    c.append("text").attr("x", x + 3).attr("y", y + 72).text(NOMS_COURTS[fs[0].properties.district_id.split("-")[0]] || nom);
  });

  const idDe = el => { const v = d3.select(el).datum(); return v.id || v.properties.district_id; };
  const tous = [...elements.values(), ...enfants.nodes(), ...carresParId.values()];  // map, strip, inset + cartogram
  for (const el of tous) {
    d3.select(el).attr("fill", d.couleur(idDe(el))).classed("vacant", d.vacant(idDe(el)))
      .on("mouseover", () => on.survol(idDe(el)))
      .on("mouseout", () => on.survol(null))
      .on("click", () => on.clic(idDe(el), el));
  }

  // square postions: mainland around centroids, overseas + abroad around it, on the side where they are
  const cote = s => 2 * 0.886 * s.k * Math.sqrt(popMoyenne); // size of avg square, same for all
  const AUTOUR = {"099": [0, 0.02, 4], "975": [0, 0.22], "971": [0, 0.30], "977": [1, 0.30], "972": [0, 0.39], "973": [1, 0.39],
                  "987": [0, 0.52], "988": [1, 0.52], "986": [0, 0.60], "974": [-1, 0.70, 3], "976": [-1, 0.83]};  // column (-1 : right side), height
  function placerCarres() {
    const cadre = [[130, 70], [W - 80, H - 20]];  // 70 px on top so squares dont touch the edge
    const pc = d3.geoConicConformal().parallels([44, 49]).rotate([-3, 0]).fitExtent(cadre, {type: "FeatureCollection", features: metro});
    const k = 6.6 * Math.min(W - 210, H - 40) / 560 / Math.sqrt(popMoyenne);
    sieges.forEach(s => s.k = k);
    const m = sieges.filter(s => s.f).map(s => { const [x, y] = d3.geoPath(pc).centroid(s.f); return {s, x, y, x0: x, y0: y, r: 1.1 * cote(s) / 2 / 0.886}; });
    const sim = d3.forceSimulation(m).force("x", d3.forceX(n => n.x0).strength(0.15)).force("y", d3.forceY(n => n.y0).strength(0.15))
      .force("collide", d3.forceCollide(n => n.r + 0.4).iterations(3)).stop();
    for (let t = 0; t < 300; t++) sim.tick();
    m.forEach(n => { n.s.x = n.x; n.s.y = n.y; });
    noms = [];
    d3.groups(sieges.filter(s => !s.f), s => s.dep).forEach(([dep, liste]) => {
      const [col, h, nc = Math.ceil(Math.sqrt(liste.length))] = AUTOUR[dep];
      const c = d3.max(liste, cote) + 1.5, x = col < 0 ? W - 10 - nc * c : 10 + col * 52, y = 55 + h * (H - 75);
      liste.forEach((s, i) => { s.x = x + (i % nc) * c + c / 2; s.y = y + Math.floor(i / nc) * c + c / 2; });
      noms.push({x, y: y + Math.ceil(liste.length / nc) * c + 10, t: NOMS_COURTS[dep]});
    });
    poser(carres);
  }

  // put squares (selection or transition) + overseas names in place
  function poser(sel) {
    sel.attr("x", s => s.x - cote(s) / 2).attr("y", s => s.y - cote(s) / 2).attr("width", cote).attr("height", cote);
    gNoms.selectAll("text").data(noms).join("text").attr("x", n => n.x).attr("y", n => n.y).text(n => n.t);
  }

  // city -> constituency (to put its name near the square), only looked up once
  const circoDe = new Map();
  const circoDeVille = v => {
    const cle = v.name + v.department;
    if (!circoDe.has(cle)) {
      const f = metro.find(f => f.properties.district_id.startsWith(v.department + "-") && d3.geoContains(f, [v.lon, v.lat]));
      circoDe.set(cle, f && sieges.find(s => s.f === f));
    }
    return circoDe.get(cle);
  };

  // cities: 15 max,most populated in view. label too close to another one -> skipped
  function placerVilles(t) {
    const seuil = Math.max(20000, 200000 / t.k), boites = [], gardees = [], serrees = [];
    const siennes = choisie ? (d.villesCirco[choisie] || []).slice(0, 2) : [];
    for (const [nom, , lon, lat] of siennes) {
      let p = proj([lon, lat]);
      if (carto) { const s = sieges.find(s => s.id === choisie); p = [s.x, s.y]; }
      if (!carto || !gardees.length) {
        const [px, py] = t.apply(p), court = carto ? siennes.map(v => v[0]).join(", ") : nom;
        const b = [px - 4, py - 18, px + 8 + court.length * 7.5, py + 4]; // only the bold name, 13px ~7.5px a letter
        if (serrees.some(a => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])) continue;   //2nd name on top of the 1st -> skiped, comes back when zooming
        serrees.push(b);
        boites.push([px - 20, py - 25, px + 25 + court.length * 7.5, py + 15]);
        gardees.push({name: court.replace(/ arrondissement/g, ""), department: "choisie", px, py, sienne: true});
      }
    }
    for (const v of d.villes) {
      if (siennes.some(u => u[0] === v.name)) continue;
      if (v.population < seuil || gardees.length >= 15) break;
      let p = proj([v.lon, v.lat]);
      if (carto) { const s = circoDeVille(v); if (!s) continue; p = [s.x, s.y]; }
      const [px, py] = t.apply(p);
      if (px < 0 || px > W || py < 0 || py > H) continue;
      const b = [px - 20, py - 25, px + 25 + v.name.length * (v.population >= 150000 ? 6.6 : 5.6), py + 15]; // name + margin
      if (boites.some(a => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])) continue;
      boites.push(b);
      gardees.push({...v, px, py});
    }
    const s = villes.selectAll("g").data(gardees, v => v.name + v.department).join(e => {
      const n = e.append("g");
      n.append("circle").attr("r", 2.2);
      n.append("text").attr("x", 4).attr("y", -3).classed("grande", v => v.population >= 150000).text(v => v.name);
      return n;
    });
    s.attr("transform", v => `translate(${v.px},${v.py})`).classed("sienne", v => v.sienne);
  }

  const zoom = d3.zoom().scaleExtent([1, 60])
    .on("zoom", e => {
      g.attr("transform", e.transform);
      deps.attr("opacity", Math.max(0, Math.min(1, (8 - e.transform.k) / 3)));
      encart.attr("display", carto || e.transform.k > 3 ? "none" : null);  // up close IGN borders dont line up exactly w/ the consituencies anymore
      placerVilles(e.transform);
    });
  svg.call(zoom);

  function dimensionner() {
    const r = svg.node().getBoundingClientRect();
    if (r.width === W && r.height === H) return;
    const t = d3.zoomTransform(svg.node()), centre = W && !carto && proj.invert(t.invert([W / 2, H / 2]));  // point at centre of view
    W = r.width; H = r.height;
    svg.attr("viewBox", [0, 0, W, H]);
    bande.attr("viewBox", [0, 0, bande.node().getBoundingClientRect().width, 106]);
    proj.fitExtent([[200, 20], [W - 20, H - 20]], {type: "FeatureCollection", features: metro});  //room on the left for the inset
    circos.attr("d", path);
    lignes.attr("d", path);
    placerCarres();
    zoom.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]]);
    if (!centre) return svg.call(zoom.transform, carto ? t : d3.zoomIdentity);
    const [x, y] = proj(centre);  // same zoom, same point in the middle
    svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(t.k).translate(-x, -y));
  }
  dimensionner();
  new ResizeObserver(dimensionner).observe(svg.node());

  // switching view: back to all France, then outlines fade out + each square
  // starts from center of its constituency (or goes back to it), direct = no anim, for landing view
  async function montrer(v, direct = false) {
    if ((v !== "carte") === carto) return;
    carto = v !== "carte";
    const D = d.fige || direct ? 0 : 1500;
    bande.style("display", carto ? "none" : null);  // overseas already in cartogram
    encart.attr("display", carto ? "none" : null);
    dimensionner(); // w/o the strip the map gets its height
    await svg.transition().duration(D && 400).call(zoom.transform, d3.zoomIdentity).end().catch(() => {});
    const depart = s => s.f ? path.centroid(s.f) : [s.x, s.y];
    const t = carres.transition().duration(D).ease(d3.easeExpInOut);
    if (carto) {
      gCarto.attr("display", null);
      gNoms.attr("opacity", 0);
      carres.attr("transform", s => { const [x, y] = depart(s); return `translate(${x - s.x},${y - s.y}) translate(${s.x},${s.y}) scale(0.01) translate(${-s.x},${-s.y})`; });
      t.delay((s, i) => D && i * 0.8).attr("transform", s => `translate(0,0) translate(${s.x},${s.y}) scale(1) translate(${-s.x},${-s.y})`);
      circos.transition().duration(D).style("opacity", 0);
      deps.transition().duration(D / 2).style("opacity", 0);
      gNoms.transition().delay(D).duration(D && 400).attr("opacity", 1);
    } else {
      gNoms.attr("opacity", 0);
      t.attr("transform", s => { const [x, y] = depart(s); return `translate(${x - s.x},${y - s.y}) translate(${s.x},${s.y}) scale(0.01) translate(${-s.x},${-s.y})`; })
        .on("end", (s, i) => { if (i === sieges.length - 1) gCarto.attr("display", "none"); });
      // at the end remove opacity set on each outline, else it hides the fading when hovering the bars
      circos.transition().duration(D).style("opacity", 1).on("end", function () { d3.select(this).style("opacity", null); });
      deps.transition().delay(D / 2).duration(D / 2).style("opacity", 1);
    }
    placerVilles(d3.zoomTransform(svg.node()));
  }

  const element = id => (carto ? carresParId : elements).get(id) || elements.get(id);
  const duree = () => d.fige ? 0 : 750;
  return {
    element, montrer,
    marquer(id) {
      choisie = d.ids.includes(id) ? id : null;
      placerVilles(d3.zoomTransform(svg.node()));
      for (const el of tous) d3.select(el).classed("choisie", idDe(el) === id);
      for (const m of [elements, carresParId]) if (m.get(id)) d3.select(m.get(id)).raise();
      enfants.filter(f => f.properties.district_id === id).raise();
    },
    surligner(garde) {  // garde(id) true: constituency stays visble, null: everything comes back
      for (const el of tous) d3.select(el).classed("efface", garde ? !garde(idDe(el)) : false).classed("garde", garde ? garde(idDe(el)) : false);
    },
    cadrer(id) {  //zoom on constituency (map) or its square (cartogram), returns a promise
      let x0, y0, x1, y1, kmax = 60;
      if (carto) {
        const s = sieges.find(s => s.id === id);
        if (!s) return Promise.resolve();
        [x0, y0, x1, y1] = [s.x - 40, s.y - 40, s.x + 40, s.y + 40]; kmax = 3;  // square + its neigbours
      } else {
        const f = metro.find(f => f.properties.district_id === id);
        if (!f) return Promise.resolve();
        [[x0, y0], [x1, y1]] = path.bounds(f);
      }
      const k = Math.min(kmax, 0.6 / Math.max((x1 - x0) / W, (y1 - y0) / H));
      const t = d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
      return svg.transition().duration(duree()).call(zoom.transform, t).end().catch(() => {});
    },
    zoomer: k => svg.transition().duration(duree() / 2).call(zoom.scaleBy, k),
    voir(lon, lat, k) {  // testing: center map on a point
      const [x, y] = proj([lon, lat]);
      svg.call(zoom.transform, d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-x, -y));
    },
    france: () => svg.transition().duration(duree()).call(zoom.transform, d3.zoomIdentity),
  };
}
