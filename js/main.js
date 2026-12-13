// load tables, seats panel, search by postcode or name, constituency flies over to the panel

const DATA = "data/"; // data/ next to index.html (links to construction/data in the working folder) so the folder runs alone
// softer hues 21/11 (saturation x 0.8, bit lighter), purple lightened again in the evening (+0.05), v4:#dc2f55, #ec8a14, #2f9de8, #7a2f8f
const BLOCS = [["left", "left", "#ce4c69"], ["centre", "centre", "#d98f36"], ["right", "right", "#4ea0d8"],
               ["rn", "far right", "#8e45a2"], ["other", "others", "#a9adba"]];
const VACANT = "#eeeeee";
// full group names (dev 22/11), acronym stays on the charts, full name in text + hover
const NOMS = {"LFI-NFP": "La France insoumise - Nouveau Front populaire", "GDR": "Gauche démocrate et républicaine",
              "ECOS": "Écologiste et social", "SOC": "Socialistes et apparentés", "DEM": "Les Démocrates",
              "EPR": "Ensemble pour la République", "HOR": "Horizons & Indépendants", "DR": "Droite républicaine",
              "UDR": "Union des droites pour la République", "RN": "Rassemblement national",
              "LIOT": "Libertés, indépendants, outre-mer et territoires", "NI": "non-attached"};
const nomLong = g => NOMS[g] ? `${NOMS[g]} (${g})` : g;
const SANS_CONTOUR_NOMS = {"977": "Saint Barthélemy and Saint Martin", "986": "Wallis and Futuna",
                           "987": "French Polynesia", "988": "New Caledonia", "099": "French residents abroad"};
// themes from categories.csv but in english
const THEMES = {all: "All votes", overseas: "Overseas", social_protection: "Social protection, family and pensions", budget_tax: "Budget and tax",
                international_defence: "International and defence", agriculture_food: "Agriculture and food", health: "Health",
                institutions_elections: "Institutions and elections", security_justice: "Security, justice and immigration",
                housing_local: "Housing and local government", energy_environment: "Energy, environment and transport",
                economy_work: "Economy and work", education_culture: "Education, culture, sport and remembrance"};
const DEPARTEMENTS_EN = {"Guyane": "French Guiana", "La Réunion": "Réunion"}; //the other names stay as is
const rangEn = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");  // 1st, 2nd, 11th
const params = new URLSearchParams(location.search);
if (params.has("seul")) document.documentElement.classList.add("seul");

Promise.all([
  d3.json(DATA + "districts_fine.geojson"),
  d3.json(DATA + "departments.geojson"),
  d3.csv(DATA + "cities.csv", d3.autoType),
  d3.csv(DATA + "deputies.csv"),
  d3.csv(DATA + "districts.csv"),
  d3.json(DATA + "postcodes.json"),
  d3.csv(DATA + "categories.csv", d3.autoType),
  d3.json(DATA + "villes_par_circo.json"),  // made by villes_par_circo.py, not the notebook
]).then(([contours, departements, villes, deputes, circos, codes, categories, villesCirco]) => {
  const elu = new Map(deputes.filter(p => p.active === "1").map(p => [p.district_id, p]));
  const departement = new Map(contours.features.map(f => [f.properties.district_id.split("-")[0], f.properties.department]));
  const population = new Map(circos.map(c => [c.district_id, +c.population || null]));  // for teh size of cartogram squares

  // group color : hue of its bloc, lighter for each next group in the bloc
  const GROUPES = ["LFI-NFP", "GDR", "ECOS", "SOC", "DEM", "EPR", "HOR", "DR", "UDR", "RN", "LIOT", "NI"];  // left -> right like the seat numbers (DEM left of EPR, 22/11), then others
  const blocDe = new Map([...elu.values()].map(p => [p.group, p.bloc]));
  const nuance = new Map(BLOCS.flatMap(([b, , c]) => {
    const gs = GROUPES.filter(g => blocDe.get(g) === b);
    // darker far from middle of hemicycle: left side for the left, right side for RN + UDR (21/11)
    // centre too: DEM near the middle = lightest, EPR, HOR darkest (seat numbers, 22/11)
    const rang = i => b === "rn" || b === "centre" ? gs.length - 1 - i : i;
    return gs.map((g, i) => [g, d3.interpolateRgb(c, "#fff")(0.45 * rang(i) / Math.max(1, gs.length - 1))]);
  }));
  const d = {
    contours, departements, villes, villesCirco, fige: params.has("fige"),
    ids: circos.map(c => c.district_id),
    population: id => population.get(id),
    vacant: id => !elu.has(id),
    couleur(id) {  //map, cartogram + panel : deputy's group
      const p = elu.get(id);
      return p ? nuance.get(p.group) : VACANT;
    },
  };

  const lieu = id => {
    const [dep, n] = id.split("-");
    const nom = SANS_CONTOUR_NOMS[dep] || (elu.get(id) || {}).department || departement.get(dep) || dep;
    return `${DEPARTEMENTS_EN[nom] || nom}, ${rangEn(+n)} constituency`;
  };
  const qui = id => {
    const p = elu.get(id);
    return p ? `${p.first_name} ${p.last_name}, ${nomLong(p.group)}` : "vacant seat";
  };
  const info = texte => d3.select("#info").html(texte || "&nbsp;");

  const carte = creerCarte(d, {
    survol: id => info(id && `${lieu(id)} · ${qui(id)}`),
    clic: (id, el) => choisir(id, el),
  });
  carte.montrer("cartogramme", true);  // land on cartogram first: one seat = one square

  // panel before any click: seats per bloc split by group + absolute majority
  // hover a group -> only its constituncies stay on the map
  const parGroupe = d3.rollup([...elu.values()], v => v.length, p => p.group);
  const lignes = [...BLOCS.map(([b, nom]) => {
                    const gs = GROUPES.filter(g => blocDe.get(g) === b);
                    let x0 = 0;
                    return {b, nom, morceaux: gs.map((g, i) => {
                      const m = {g, n: parGroupe.get(g), x0, fond: nuance.get(g)};
                      x0 += m.n;
                      return m;
                    })};
                  }),
                  {b: null, nom: "vacant", morceaux: [{g: null, n: d.ids.length - elu.size, x0: 0, fond: "url(#hachures)"}]}];
  const MAJORITE = Math.floor(d.ids.length / 2) + 1;
  const barres = d3.select("#barres"), lw = barres.node().getBoundingClientRect().width, hb = lignes.length * 24 + 16;
  const x = d3.scaleLinear().domain([0, MAJORITE]).range([70, lw - 40]);
  barres.attr("viewBox", [0, -22, lw, hb + 22]).attr("height", hb + 22).style("overflow", "visible");  // room for bubble above 1st row
  const ligne = barres.selectAll("g.ligne").data(lignes).join("g").attr("class", "ligne").attr("transform", (l, i) => `translate(0,${i * 24})`);
  ligne.append("text").attr("y", 15).text(l => l.nom);
  ligne.selectAll("rect").data(l => l.morceaux).join("rect")
    .attr("x", m => x(m.x0)).attr("y", 4).attr("height", 16).attr("width", m => x(m.n) - x(0)).attr("fill", m => m.fond)
    .attr("stroke", m => m.g ? "#fff" : "#ccc")
    .on("mouseover", function (e, m) {
      carte.surligner(id => m.g ? (elu.get(id) || {}).group === m.g : !elu.has(id));
      info(m.g ? `${nomLong(m.g)}: ${m.n} seats` : `${m.n} vacant seats`);
      // bubble over the piece : acronym + nb of seats
      const i = lignes.findIndex(l => l.morceaux.includes(m)), cx = x(m.x0) + (x(m.n) - x(0)) / 2;
      const bulle = barres.append("g").attr("class", "bulle").attr("transform", `translate(${cx},${i * 24 + 2})`);
      const t = bulle.append("text").attr("text-anchor", "middle").attr("y", -8).text(m.g ? `${nomLong(m.g)} · ${m.n} seats` : `${m.n} vacant seats`);
      // long names: shift the text so it stays in the panel, arrow stays on the piece
      const w = t.node().getBBox().width, dx = Math.max(0, w / 2 + 6 - cx) - Math.max(0, cx + w / 2 + 6 - lw);
      t.attr("x", dx);
      const b = t.node().getBBox();
      bulle.insert("rect", "text").attr("x", b.x - 6).attr("y", b.y - 3).attr("width", b.width + 12).attr("height", b.height + 6).attr("rx", 3);
      bulle.insert("path", "text").attr("d", `M-5,${b.y + b.height + 3}L0,${b.y + b.height + 8}L5,${b.y + b.height + 3}Z`);
    })
    .on("mouseout", () => { carte.surligner(null); info(null); barres.selectAll("g.bulle").remove(); });
  ligne.append("text").attr("x", l => x(d3.sum(l.morceaux, m => m.n)) + 6).attr("y", 15).text(l => d3.sum(l.morceaux, m => m.n));
  barres.append("line").attr("x1", x(MAJORITE)).attr("x2", x(MAJORITE)).attr("y1", 0).attr("y2", hb - 14).attr("stroke", "#222").attr("stroke-dasharray", "3,3");
  barres.append("text").attr("x", x(MAJORITE)).attr("y", hb - 2).attr("text-anchor", "end").text(`absolute majority: ${MAJORITE}`);

  // profile of chosen constituency, in panel
  const profil = creerProfil(circos);

  // who votes like whom w/ theme menu: circle of deputies,then one cell per pair of groups
  const parId = new Map(deputes.map(p => [p.deputy_id, p]));
  const accords = creerAccords({depute: id => parId.get(id)});
  const cercle = creerCercle({blocs: BLOCS, groupes: GROUPES, nuance: g => nuance.get(g) || VACANT}, {clic: (id, el) => choisir(id, el)});
  const matrice = creerMatrice({blocs: BLOCS, groupes: GROUPES, bloc: g => blocDe.get(g), nuance: g => nuance.get(g) || VACANT});
  const themes = [categories[0], ...categories.slice(1).sort((a, b) => b.n_rollcalls - a.n_rollcalls)];
  d3.select("#theme").selectAll("option").data(themes).join("option").attr("value", t => t.category_id).text(t => THEMES[t.category_id] || t.label_fr);
  d3.select("#theme").on("change", async function () {
    await accords.montrer(this.value);
    cercle.dessiner(accords.etat());
    matrice.dessiner(accords.etat());
  }).dispatch("change");
  d3.selectAll("#traits input").on("change", () => cercle.traits(
    d3.selectAll("#traits input[value]:checked").nodes().map(n => n.value), d3.select("#disperses").property("checked")));
  d3.select("#proches").on("input", function () { d3.select("#nb-proches").text(this.value); cercle.proches(+this.value); });
  // checkbox: closest ones taken outside deputy's own group (?hors=1 ticks it on load)
  d3.select("#hors-groupe").on("change", function () { cercle.horsGroupe(this.checked); });
  if (params.has("hors")) d3.select("#hors-groupe").property("checked", true).dispatch("change");
  // deputy picked in circle + buton to remove their black lines
  const marquerCercle = id => { cercle.selectionner(id); d3.select("#sans-choix").property("disabled", !id); };
  d3.select("#sans-choix").on("click", () => marquerCercle(null));

  async function choisir(id, source, champ) {
    d3.select("#choix").html("");
    // other deputy -> empty the search box not used, an old postcode or name would'nt match anymore
    if (champ != "cp") d3.select("#cp").property("value", "");
    if (champ != "nom") d3.select("#nom").property("value", "");
    marquerCercle((elu.get(id) || {}).deputy_id || null);
    carte.marquer(id);
    await carte.cadrer(id);
    const p = elu.get(id);
    d3.select("#profil-nom").text(p ? `${p.first_name} ${p.last_name}` : "Vacant seat");
    d3.select("#profil-lieu").text(`${lieu(id)}${p ? " · " + nomLong(p.group) : ""}`);
    d3.select("#sieges").attr("hidden", true);
    d3.select("#profil").attr("hidden", null);
    profil.montrer(id, p ? d.couleur(id) : "#999");
    envol(id, source || carte.element(id) || document.getElementById("nom")); // no outline -> starts from name feild
  }

  // constituency shape leave the map, lands on top of the panel
  function envol(id, source) {
    const f = contours.features.find(f => f.properties.district_id === id);
    const forme = f ? d3.geoPath(d3.geoConicConformal().parallels([44, 49]).rotate([-3, 0]).fitExtent([[4, 4], [96, 96]], f))(f)
                    : "M4,4H96V96H4Z";
    const icone = d3.select("#icone").style("visibility", "hidden");
    icone.select("path").attr("d", forme).attr("fill", d.couleur(id));

    // 100 x 100 box centered on a screen rect
    const pose = (r, cote) => ({x: r.left + r.width / 2 - cote / 2, y: r.top + r.height / 2 - cote / 2, s: cote / 100});
    const r0 = source.getBoundingClientRect(), r1 = icone.node().getBoundingClientRect();
    if (r1.bottom < 0 || r1.top > innerHeight) return icone.style("visibility", null);  //panel off screen: no flight
    const a = pose(r0, Math.max(r0.width, r0.height) * 100 / 92), b = pose(r1, r1.width);

    const vol = d3.select("body").append("svg").attr("class", "envol");
    const trace = vol.append("path").attr("d", forme).attr("fill", d.couleur(id));
    vol.transition().duration(d.fige ? 0 : 1000).ease(d3.easeCubicInOut)
      .tween("envol", () => t => {
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, s = a.s + (b.s - a.s) * t;
        trace.attr("transform", `translate(${x},${y}) scale(${s})`);
      })
      .on("end interrupt", () => { vol.remove(); icone.style("visibility", null); });
  }

  function toutLaFrance() {
    d3.selectAll("#cp, #nom").property("value", "");  // nothing chosen anymore
    d3.select("#choix").html("");
    marquerCercle(null);
    carte.marquer(null);
    carte.france();
    d3.select("#profil").attr("hidden", true);
    d3.select("#sieges").attr("hidden", null);
  }

  // postcode: one constituency -> go there, several -> let them pick
  d3.select("#cp").on("change", function () {
    const cp = this.value.trim(), liste = codes.postcodes[cp];
    if (!liste) return info(`unknown postcode ${cp}`);
    const ids = [...new Set(liste.flatMap(i => codes.communes[i][1].split(",")))];
    if (ids.length === 1) return choisir(ids[0], null, "cp");
    const choix = d3.select("#choix").html(`<span class="formLb">${cp} is shared by ${ids.length} constituencies:</span> `);
    ids.forEach(id => choix.append("input").attr("type", "button").attr("value", `${lieu(id)} · ${qui(id)}`).on("click", () => choisir(id, null, "cp")));
  });

  // deputy name
  const parNom = new Map([...elu.values()].map(p => [`${p.first_name} ${p.last_name}`, p.district_id]));
  d3.select("#deputes").selectAll("option").data([...parNom.keys()].sort((x, y) => x.localeCompare(y, "fr"))).join("option").attr("value", x => x);
  d3.select("#nom").on("change", function () { if (parNom.has(this.value)) choisir(parNom.get(this.value), null, "nom"); });

  d3.select("#plus").on("click", () => carte.zoomer(2));
  d3.select("#moins").on("click", () => carte.zoomer(0.5));
  d3.select("#france").on("click", toutLaFrance);
  d3.selectAll("input[name=vue]").on("change", function () { carte.montrer(this.value); });
  d3.select("#retour").on("click", toutLaFrance);

  // testing : ?cp=91120, ?circo=91-06, ?zoom=4, ?vue=2.35,48.86,8 (lon, lat, zoom), ?theme=health, ?fige=1 (no anim),
  // ?seul=1 (only "who votes like whom", for screenshots), ?carte=1 (map instead of cartogram)
  if (params.has("theme")) d3.select("#theme").property("value", params.get("theme")).dispatch("change");
  if (params.has("carte")) d3.select("input[name=vue][value=carte]").property("checked", true).dispatch("change");
  if (params.has("groupe")) d3.selectAll("#barres rect").filter(m => m.g === params.get("groupe")).dispatch("mouseover");  // mockup : for screenshot of the hover
  if (params.has("zoom")) carte.zoomer(+params.get("zoom"));
  if (params.has("vue")) carte.voir(...params.get("vue").split(",").map(Number));
  if (params.has("cp")) d3.select("#cp").property("value", params.get("cp")).dispatch("change");
  if (params.has("circo")) choisir(params.get("circo"));
});

// little pastel arrows bottom/top of window when theres more to scroll
function fleches() {
  const y = window.scrollY, fin = document.documentElement.scrollHeight - window.innerHeight;
  d3.select("#vers-haut").classed("visible", y > 10);
  d3.select("#vers-bas").classed("visible", y < fin - 10);
  const p = document.getElementById("panneau"); // indicators can be longer then the panel
  d3.select("#panneau-haut").classed("visible", p.scrollTop > 2);
  d3.select("#panneau-bas").classed("visible", p.scrollTop < p.scrollHeight - p.clientHeight - 2);
}
addEventListener("scroll", fleches);
addEventListener("resize", fleches);
new ResizeObserver(fleches).observe(document.body);
document.getElementById("panneau").addEventListener("scroll", fleches);
new ResizeObserver(fleches).observe(document.getElementById("profil"));
new ResizeObserver(fleches).observe(document.getElementById("sieges"));
