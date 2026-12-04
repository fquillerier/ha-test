// Panneau « Chauffage » pour Home Assistant : reprend la page Accueil de l'app
// Chauffage (PAC Hitachi Yutaki via Hi Kumo), avec les entités du fork Overkiz.
// Les entités sont retrouvées par leur identifiant unique (adresse Overkiz + état),
// donc les renommages dans Home Assistant ne cassent rien.

const ICONES = {
  flamme: '<path d="M12 22c4 0 7-3 7-7 0-3-2-5-3-7-1 2-2 3-3 3 0-3-1-6-4-9 0 4-4 7-4 13 0 4 3 7 7 7z"/>',
  flocon: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.6 10.4l3.4-.9-.9-3.4M20.4 13.6l-3.4.9.9 3.4M6.1 17.9l.9-3.4-3.4-.9M17.9 6.1l-.9 3.4 3.4.9"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lune: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  main: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 16a1.5 1.5 0 0 1 2.5-1.7L8 17"/>',
  calendrier: '<path d="M4 5h16v15H4zM4 10h16M8 3v4M16 3v4"/>',
  valise: '<path d="M4 8h16v12H4zM9 8V5h6v3M4 13h16"/>',
  goutte: '<path d="M12 2.7l5.7 5.7a8 8 0 1 1-11.4 0z"/>',
  eclair: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  bouclier: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  marche: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  alerte: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  ventilo: '<circle cx="12" cy="12" r="1.5"/><path d="M12 10.5C12 6 13 3 15.5 3S18 6.5 12 10.5zM13.5 12C18 12 21 13 21 15.5S17.5 18 13.5 12zM12 13.5C12 18 11 21 8.5 21S6 17.5 12 13.5zM10.5 12C6 12 3 11 3 8.5S6.5 6 10.5 12z"/>',
  jauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/>',
  sablier: '<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>',
  fleche_haut: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  sapin: '<path d="M12 2l6 9h-4l4 6H6l4-6H6z"/><path d="M12 17v5"/>',
  depart: '<path d="M4 12h14M13 6l6 6-6 6"/>',
  retour: '<path d="M20 12H6M11 6l-6 6 6 6"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
const ic = (n, c = "currentColor", t = 18) =>
  `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ""}</svg>`;
const mi = (n, c) => ic(n, c, 13);
// Icône + texte qui ne se séparent pas au retour à la ligne
const bout = (icone, texte) => `<span class="bout">${icone}${texte}</span>`;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);
const fmt = (v, u = "°") => (num(v) === null ? "–" : `${String(+num(v).toFixed(1)).replace(".", ",")}${u}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Le compteur Hi Kumo compte en dixièmes de kWh (même coefficient que l'app Chauffage)
const COEF_KWH = 0.1;

const STATUTS = {
  "heat thermo-on": ["En marche · Chauffe", "ok", true],
  "cool thermo-on": ["En marche · Refroidit", "ok", true],
  "heat thermo-off": ["En marche · Consigne atteinte", "attente", false],
  "cool thermo-off": ["En marche · Consigne atteinte", "attente", false],
  "heat demand-off": ["En marche · Pas de demande", "attente", false],
  "cool demand-off": ["En marche · Pas de demande", "attente", false],
};
const ST_ICO = { ok: ["flamme", "#f97316", "hot"], attente: ["sablier", "#cbd5e1", ""], arret: ["marche", "#cbd5e1", ""], alarme: ["alerte", "#fecaca", "err"] };

const CSS = `
  :host{--bg:#0f172a;--card:#1e293b;--line:#334155;--txt:#f1f5f9;--mut:#94a3b8;--hot:#f97316;--hot2:#fdba74;--eco:#4ade80;
        --err:#fca5a5;--cold:#38bdf8;--cold2:#7dd3fc;display:block;min-height:100vh;background:var(--bg);color:var(--txt);
        font-family:-apple-system,system-ui,sans-serif}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .page{max-width:560px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 12px) 14px calc(env(safe-area-inset-bottom) + 24px)}
  button{font-family:inherit;cursor:pointer}
  svg{flex-shrink:0}
  h1{font-size:22px;margin:4px 0 12px}
  .tete{display:flex;align-items:center;gap:8px}.tete h1{flex:1}.tete span{font-size:12px;color:var(--mut)}
  .menu{width:40px;height:40px;border:none;border-radius:10px;background:var(--card);color:var(--txt);display:flex;align-items:center;justify-content:center}
  .card{background:var(--card);border-radius:16px;padding:14px;margin-bottom:12px}
  .k{color:var(--mut);font-size:12px}.v{font-size:19px;font-weight:600;margin-top:2px}.t{font-size:17px;font-weight:600}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .mini{background:var(--card);border-radius:12px;padding:10px 4px;text-align:center}
  .mini .k,.res{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.mini .k{justify-content:center;font-size:11px}
  .ligne{display:flex;justify-content:space-between;align-items:center;gap:10px}
  .ico{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:var(--line)}
  .ico.hot{background:rgba(249,115,22,.16)}.ico.cold{background:rgba(56,189,248,.14)}.ico.eco{background:rgba(74,222,128,.14)}
  .ico.err{background:#7f1d1d}.ico.vac{background:rgba(167,139,250,.16)}
  .alerte{background:#3b1219;border:1px solid #b91c1c;border-radius:16px;padding:14px;margin-bottom:12px;display:flex;gap:12px}
  .alerte b{color:#fecaca}.alerte p{margin:2px 0 0;font-size:13px;color:var(--err);line-height:1.4}
  .inter{width:56px;height:32px;border-radius:99px;border:none;background:#475569;position:relative;padding:0;flex-shrink:0}
  .inter::after{content:"";position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:#e2e8f0;transition:left .15s}
  .inter.on{background:var(--hot)}.inter.on::after{left:28px;background:#fff}
  .duo{display:flex;gap:8px;margin-top:12px}
  .duo button{flex:1;min-height:44px;border-radius:12px;border:none;background:var(--bg);color:var(--mut);font-size:14px;display:flex;align-items:center;justify-content:center;gap:6px}
  .duo button.act[data-val=heat]{background:var(--hot);color:#1c0a00;font-weight:600}
  .duo button.act[data-val=cool]{background:var(--cold);color:#082f49;font-weight:600}
  .section{font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.05em;margin:16px 0 8px}
  .rang{display:flex;align-items:center;gap:12px;width:100%;background:var(--card);border:none;border-radius:16px;padding:14px;margin-bottom:10px;color:var(--txt);text-align:left;font-size:inherit}
  .rang .nom{font-size:16px;font-weight:600}.rang .res{font-size:12px;color:var(--mut);margin-top:2px}
  .bout{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
  .rang .gros{font-size:26px;font-weight:300;white-space:nowrap}.rang.inactif{opacity:.55}
  .rond{width:52px;height:52px;border-radius:50%;border:none;background:var(--line);color:var(--txt);font-size:24px}
  .apercu{display:grid;grid-template-columns:1fr auto auto;gap:8px 18px;align-items:center;font-size:14px;margin:14px 0;background:var(--bg);border-radius:12px;padding:12px}
  .btn{width:100%;min-height:50px;border:none;border-radius:14px;background:var(--hot);color:#1c0a00;font-size:16px;font-weight:700}
  .btn2{width:100%;min-height:50px;border:1px solid #475569;border-radius:14px;background:none;color:var(--txt);font-size:16px;font-weight:600}
  .note{font-size:13px;color:var(--mut);line-height:1.45}.cache{display:none!important}.err{color:var(--err)}
  #voile{position:fixed;inset:0;background:rgba(2,6,23,.6);z-index:20}
  #feuille{position:fixed;left:0;right:0;bottom:0;z-index:21;background:var(--card);border-radius:22px 22px 0 0;
           padding:10px 20px calc(env(safe-area-inset-bottom) + 24px);display:flex;flex-direction:column;gap:14px;max-width:560px;margin:0 auto}
  #feuille h2{margin:0;font-size:20px}#feuille p{margin:0;font-size:14px;line-height:1.5;color:#cbd5e1}
  .poignee{width:40px;height:5px;border-radius:99px;background:#475569;align-self:center}
  .avant{background:var(--bg);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px}
  .avant div{display:flex;justify-content:space-between}.avant span:first-child{color:var(--mut)}.avant span:last-child{font-weight:600}
  #toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 24px);transform:translateX(-50%);z-index:30;
         background:#000d;padding:10px 16px;border-radius:10px;font-size:14px;display:none;max-width:90%}
`;

class PacPanel extends HTMLElement {
  constructor() {
    super();
    this._carte = null; // { "1:modbus:XState": entity_id, "2:climate": entity_id, ... }
    this._ecoOuvert = false;
    this._ecoReg = null;
    this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    const avant = this._hass;
    this._hass = hass;
    if (!this._carte) { if (!this._chargement) this._chargerCarte(); return; }
    // Ne redessine que si une entité de la PAC a changé
    if (!avant || Object.values(this._carte).some((id) => avant.states[id] !== hass.states[id])) this._rendre();
  }
  set narrow(v) { this._narrow = v; if (this._carte) this._rendre(); }
  set panel(_) {}

  // Retrouve les entités Overkiz du fork à partir de leur identifiant unique
  async _chargerCarte() {
    this._chargement = true;
    this._squelette();
    try {
      const liste = await this._hass.callWS({ type: "config/entity_registry/list" });
      const carte = {};
      for (const e of liste) {
        if (e.platform !== "overkiz" || e.disabled_by) continue;
        const m = /#(\d+)(?:-(.+))?$/.exec(e.unique_id || "");
        if (!m) continue;
        const domaine = e.entity_id.split(".")[0];
        carte[`${m[1]}:${m[2] || domaine}:${domaine}`] = e.entity_id;
      }
      this._carte = carte;
      this._rendre();
    } catch (err) {
      this.shadowRoot.querySelector("#contenu").innerHTML =
        `<div class="card err">Impossible de lire les entités (${esc(err.message || err)}). Ce panneau demande un compte administrateur.</div>`;
    } finally {
      this._chargement = false;
    }
  }

  // Accès aux entités : appareil Overkiz (#n), clé d'état, domaine
  _id(n, cle, dom) { return this._carte?.[`${n}:${cle}:${dom}`]; }
  _st(n, cle, dom = "sensor") { const id = this._id(n, cle, dom); return id ? this._hass.states[id] : undefined; }
  _val(n, cle, dom) { return this._st(n, cle, dom)?.state; }
  _service(dom, svc, entity_id, data = {}) {
    if (!entity_id) { this._toast("Entité introuvable", true); return Promise.resolve(false); }
    return this._hass.callService(dom, svc, { entity_id, ...data })
      .then(() => { this._toast("Commande envoyée ✓"); return true; })
      .catch((e) => { this._toast(e.message || "Échec de la commande", true); return false; });
  }
  _plusInfo(entityId) {
    if (entityId) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  _squelette() {
    this.shadowRoot.innerHTML = `<style>${CSS}</style>
      <div class="page">
        <div class="tete">
          <button class="menu ${this._narrow ? "" : "cache"}" id="menu" aria-label="Menu">${ic("menu")}</button>
          <h1>Chauffage</h1>
        </div>
        <div id="contenu"><div class="card note">Chargement…</div></div>
      </div>
      <div id="voile" class="cache"></div>
      <div id="feuille" class="cache" role="dialog" aria-modal="true" aria-labelledby="f-titre">
        <div class="poignee"></div><h2 id="f-titre"></h2><p id="f-texte"></p>
        <div class="avant"><div><span>Actuellement</span><span id="f-avant"></span></div><div><span>Après</span><span id="f-apres"></span></div></div>
        <button class="btn" id="f-oui">Valider</button><button class="btn2" id="f-non">Annuler</button>
      </div>
      <div id="toast" role="status"></div>`;
    const $ = (s) => this.shadowRoot.querySelector(s);
    $("#menu").onclick = () => this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    $("#contenu").addEventListener("click", (ev) => this._clic(ev));
  }

  _toast(t, err) {
    const e = this.shadowRoot.querySelector("#toast");
    e.textContent = t; e.style.color = err ? "#fca5a5" : "#fff"; e.style.display = "block";
    clearTimeout(this._tt); this._tt = setTimeout(() => (e.style.display = "none"), 3500);
  }

  _confirmer(titre, texte, avant, apres, libelle) {
    const $ = (s) => this.shadowRoot.querySelector(s);
    return new Promise((ok) => {
      $("#f-titre").textContent = titre; $("#f-texte").textContent = texte;
      $("#f-avant").textContent = avant; $("#f-apres").textContent = apres; $("#f-oui").textContent = libelle || "Valider";
      $("#voile").classList.remove("cache"); $("#feuille").classList.remove("cache");
      const fin = (v) => { $("#voile").classList.add("cache"); $("#feuille").classList.add("cache"); ok(v); };
      $("#f-oui").onclick = () => fin(true); $("#f-non").onclick = () => fin(false); $("#voile").onclick = () => fin(false);
      $("#f-oui").focus();
    });
  }

  // Lecture de l'état de la PAC, comme pac.py dans l'app
  _pac() {
    const marche = this._val(1, "modbus:ControlUnitState", "switch"); // on / off
    const fonct = this._val(1, "modbus:OperationState");
    const degivrage = this._val(1, "modbus:DefrostingState", "binary_sensor") === "on";
    const alarme = num(this._val(1, "modbus:AlarmNumberState")) || 0;
    let statut, niveau, demande;
    if (alarme) [statut, niveau, demande] = [`Alarme ${alarme}`, "alarme", null];
    else if (marche === "off" || fonct === "off") [statut, niveau, demande] = ["Arrêtée", "arret", false];
    else if (degivrage) [statut, niveau, demande] = ["En marche · Dégivrage", "ok", true];
    else [statut, niveau, demande] = STATUTS[fonct] || [`En marche · ${fonct || "état inconnu"}`, "attente", null];
    return {
      marche, statut, niveau, demande, alarme,
      mode: this._val(1, "modbus:ControlUnitModeState", "select") || "heat",
      frequence: num(this._val(1, "modbus:CompressorFrequencyState")),
      exterieur: this._val(1, "modbus:OutdoorAmbientTemperatureState"),
      depart: this._val(1, "modbus:WaterOutletUnitTemperatureState"),
      retour: this._val(1, "modbus:WaterInletUnitTemperatureState"),
      vanne: this._val(1, "modbus:MixingValvePositionState"),
      eco: num(this._val(1, "modbus:EcoModeOffsetState", "number")),
    };
  }

  _nomAppareil(entityId) {
    const dev = this._hass.devices?.[this._hass.entities?.[entityId]?.device_id];
    return (dev?.name_by_user || dev?.name || "").trim();
  }

  _zones() {
    return [2, 3].map((n, i) => {
      const id = this._id(n, "climate", "climate");
      const c = id && this._hass.states[id];
      if (!c) return null;
      const a = c.attributes;
      return {
        n, id, num: i + 1,
        nom: this._nomAppareil(id) || a.friendly_name || `Zone ${i + 1}`,
        temperature: a.current_temperature, consigne: a.temperature,
        eco: a.preset_mode === "eco", auto: c.state === "auto",
        vacances: this._val(n, `modbus:HolidayModeZone${i + 1}State`, "switch") === "on",
        circuit: this._val(n, `modbus:ControlCircuit${i + 1}State`, "switch"),
      };
    }).filter(Boolean);
  }

  _rendre() {
    if (!this.shadowRoot.querySelector("#contenu")) this._squelette();
    const $ = (s) => this.shadowRoot.querySelector(s);
    $("#menu").classList.toggle("cache", !this._narrow);
    if (!this._id(1, "modbus:OperationState", "sensor")) {
      $("#contenu").innerHTML = `<div class="card note">Aucune PAC Hitachi trouvée. Vérifie que l'intégration Overkiz (fork) est chargée.</div>`;
      return;
    }
    const p = this._pac(), zones = this._zones(), enMarche = p.marche !== "off";
    const [icoN, icoC, icoCl] = ST_ICO[p.niveau] || ST_ICO.attente;

    // Eau chaude
    const ecsId = this._id(4, "water_heater", "water_heater"), ecs = ecsId && this._hass.states[ecsId];
    const al = this._val(4, "modbus:ControlAntiLegionellaState", "switch") === "on";
    const ecsRes = !ecs ? "Ballon non trouvé"
      : `Consigne ${fmt(ecs.attributes.temperature)} · ${ecs.state === "high_demand" ? mi("eclair", "#facc15") + "Boost" : ecs.state === "off" ? "Arrêtée" : "Normal"}`
        + (al ? ` · ${mi("bouclier", "#4ade80")}Anti-légionelle` : "");

    // Conso (compteurs Hi Kumo)
    const kwh = (n) => { const v = num(this._val(n, "core:ElectricEnergyConsumptionState")); return v === null ? null : v * COEF_KWH; };

    const ecoReg = this._ecoOuvert && this._ecoReg !== null ? this._ecoReg : p.eco;

    $("#contenu").innerHTML = `
      ${p.alarme ? `<div class="alerte"><div class="ico err">${ic("alerte", "#fecaca", 22)}</div><div><b>Alarme ${p.alarme}</b>
        <p>La PAC signale un défaut. Consulte l'écran de la commande ou ton installateur avec ce code.</p></div></div>` : ""}
      <div class="card">
        <div class="ligne" style="justify-content:flex-start">
          <div class="ico ${icoCl}">${ic(icoN, icoC, 22)}</div>
          <div style="flex:1;min-width:0"><div class="t">${esc(p.statut)}</div>
            <div class="k res">${p.demande ? bout(mi("fleche_haut", "#fdba74"), "En demande") : bout(mi("sablier", "#94a3b8"), "Pas de demande")}
              · ${bout(mi("ventilo", "#94a3b8"), p.frequence ? fmt(p.frequence, " Hz") : "Arrêt")}
              · ${p.alarme ? `<span class="err">Alarme ${p.alarme}</span>` : "Aucune alarme"}</div></div>
          <button class="inter ${enMarche ? "on" : ""}" data-act="marche" aria-label="${enMarche ? "Arrêter le système" : "Démarrer le système"}"></button>
        </div>
        <div class="duo">
          <button data-act="mode" data-val="heat" class="${p.mode === "heat" ? "act" : ""}">${ic("flamme")}Chaud</button>
          <button data-act="mode" data-val="cool" class="${p.mode === "cool" ? "act" : ""}">${ic("flocon")}Froid</button>
        </div>
        ${enMarche ? "" : `<div class="note" style="margin-top:8px;font-size:12px">PAC arrêtée : le mode s'appliquera au redémarrage.</div>`}
      </div>
      <div class="grid3">
        <div class="mini"><div class="k">${ic("sapin", "currentColor", 13)}Extérieur</div><div class="v">${fmt(p.exterieur)}</div></div>
        <div class="mini"><div class="k">${ic("depart", "currentColor", 13)}Départ</div><div class="v">${fmt(p.depart)}</div></div>
        <div class="mini"><div class="k">${ic("retour", "currentColor", 13)}Retour</div><div class="v">${fmt(p.retour)}</div></div>
      </div>

      <div class="section">Zones</div>
      ${zones.map((z) => {
        const icone = z.vacances ? ic("valise", "#c4b5fd", 22) : z.eco ? ic("lune", "#4ade80", 22) : ic("soleil", "#f97316", 22);
        const viseEco = z.eco && p.eco !== null && num(z.consigne) !== null ? `Vise ${fmt(num(z.consigne) - p.eco)}` : `Consigne ${fmt(z.consigne)}`;
        const res = z.vacances ? bout(mi("valise", "#c4b5fd"), "Vacances")
          : `${viseEco} · ${z.eco ? bout(mi("lune", "#4ade80"), "Éco") : bout(mi("soleil", "#fdba74"), "Confort")}`
            + ` · ${z.auto ? bout(mi("calendrier", "#cbd5e1"), "Programme") : bout(mi("main", "#cbd5e1"), "Manuel")}`;
        const eau = z.num === 1 && num(p.depart) !== null ? `${ic("depart", "#7dd3fc", 12)}départ ${fmt(p.depart)}`
          : z.num === 2 && num(p.vanne) !== null ? `${ic("jauge", "#7dd3fc", 12)}vanne ${fmt(p.vanne, " %")}` : "";
        return `<button class="rang ${enMarche ? "" : "inactif"}" data-info="${z.id}" aria-label="Détail ${esc(z.nom)}">
          <div class="ico ${z.vacances ? "vac" : z.eco ? "eco" : "hot"}">${icone}</div>
          <div style="flex:1;min-width:0"><div class="nom">${esc(z.nom)}</div><div class="res">${res}</div></div>
          <div style="text-align:right"><div class="gros" style="line-height:1.1">${fmt(z.temperature)}</div>
            ${eau ? `<div style="font-size:12px;color:var(--cold2);display:flex;align-items:center;justify-content:flex-end;gap:3px">${eau}</div>` : ""}</div>
          ${ic("chevron", "#94a3b8")}</button>`;
      }).join("")}
      <button class="rang" data-info="${ecsId || ""}">
        <div class="ico ${ecs ? "cold" : ""}">${ic("goutte", ecs ? "#38bdf8" : "#cbd5e1", 22)}</div>
        <div style="flex:1;min-width:0"><div class="nom">Eau chaude</div><div class="res">${ecsRes}</div></div>
        <div class="gros">${ecs ? fmt(ecs.attributes.current_temperature) : ""}</div>${ic("chevron", "#94a3b8")}</button>

      <div class="section">Confort / Éco</div>
      <div class="card" style="padding:0">
        <button class="rang" data-act="eco-ouvrir" aria-expanded="${this._ecoOuvert}" style="margin:0;background:none">
          <div class="ico eco">${ic("lune", "#4ade80", 22)}</div>
          <div style="flex:1;min-width:0"><div class="nom">Décalage éco</div>
            <div class="res">${zones.map((z) => `${esc(z.nom)} ${z.eco ? "éco" : "confort"}`).join(" · ")}</div></div>
          <div class="gros">${fmt(p.eco)}</div>
          <span style="display:flex;transition:transform .15s;${this._ecoOuvert ? "transform:rotate(90deg)" : ""}">${ic("chevron", "#94a3b8")}</span>
        </button>
        <div class="${this._ecoOuvert ? "" : "cache"}" style="padding:0 14px 14px">
          <div class="k">Écart appliqué quand une zone passe en mode éco. Ce réglage est enregistré dans la PAC.</div>
          <div class="ligne" style="justify-content:center;gap:16px;margin-top:14px">
            <button class="rond" data-act="eco" data-pas="-1" aria-label="Réduire le décalage éco">−</button>
            <div style="text-align:center;min-width:90px"><div style="font-size:40px;font-weight:600;color:var(--hot2)">${fmt(ecoReg)}</div><div class="k">d'écart</div></div>
            <button class="rond" data-act="eco" data-pas="1" aria-label="Augmenter le décalage éco">+</button>
          </div>
          <div class="apercu"><span></span><span class="k">Confort</span><span class="k">Éco (estimé)</span>
            ${zones.map((z) => `<span style="font-weight:600">${esc(z.nom)}</span><span>${fmt(z.consigne)}</span>
              <span style="color:#cbd5e1">${ecoReg === null || num(z.consigne) === null ? "–" : fmt(num(z.consigne) - ecoReg)}</span>`).join("")}</div>
          <button class="btn" data-act="eco-envoi">Envoyer à la PAC</button>
        </div>
      </div>
      <div class="card ligne" style="padding:12px 14px;font-size:13px"><span class="k" style="font-size:13px">Conso chauffage / clim (cumul)</span>
        <span style="font-weight:600">${fmt(kwh(9), "")} / ${fmt(kwh(8), "")} kWh</span></div>`;
  }

  async _clic(ev) {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.info !== undefined) return this._plusInfo(b.dataset.info);
    const p = this._pac();
    switch (b.dataset.act) {
      case "marche": {
        const arreter = p.marche !== "off";
        const ok = await this._confirmer(arreter ? "Arrêter tout le chauffage ?" : "Démarrer le chauffage ?",
          arreter ? "La PAC s'arrête pour toutes les zones. La maison va se refroidir jusqu'au redémarrage depuis l'app ou la commande murale."
                  : "La PAC redémarre avec le mode et les consignes actuels.",
          p.statut, arreter ? "Arrêtée" : "En marche", arreter ? "Arrêter" : "Démarrer");
        if (ok) this._service("switch", arreter ? "turn_off" : "turn_on", this._id(1, "modbus:ControlUnitState", "switch"));
        break;
      }
      case "mode": {
        const cible = b.dataset.val; if (cible === p.mode) return;
        const nom = (v) => (v === "cool" ? "Froid (rafraîchissement)" : "Chaud (chauffage)");
        if (await this._confirmer(`Passer en mode ${cible === "cool" ? "froid" : "chaud"} ?`, "Le changement s'applique à toute l'installation.",
            nom(p.mode), nom(cible), "Changer"))
          this._service("select", "select_option", this._id(1, "modbus:ControlUnitModeState", "select"), { option: cible });
        break;
      }
      case "eco-ouvrir":
        this._ecoOuvert = !this._ecoOuvert; this._ecoReg = p.eco; this._rendre(); break;
      case "eco":
        if (this._ecoReg === null) return;
        this._ecoReg = Math.min(10, Math.max(1, this._ecoReg + +b.dataset.pas)); this._rendre(); break;
      case "eco-envoi": {
        if (this._ecoReg === null || this._ecoReg === p.eco) { this._toast("Aucun changement à envoyer"); return; }
        if (await this._confirmer("Changer le décalage éco sur la PAC ?",
            "Ce réglage est enregistré dans la PAC elle-même. Commande pas encore testée sur ta PAC : vérifie son effet sur la commande murale.",
            fmt(p.eco), fmt(this._ecoReg), "Envoyer"))
          this._service("number", "set_value", this._id(1, "modbus:EcoModeOffsetState", "number"), { value: this._ecoReg });
        else { this._ecoReg = p.eco; this._rendre(); }
        break;
      }
    }
  }
}

customElements.define("pac-panel", PacPanel);
