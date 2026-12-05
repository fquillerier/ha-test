// Chauffage pour Home Assistant (PAC Hitachi Yutaki via Hi Kumo, entités du fork Overkiz)
// Reprend l'app Chauffage : Accueil, détail d'une zone, eau chaude.
// Deux façons de l'afficher, avec le même code :
//   - <pac-panel> : panneau plein écran (menu « Chauffage »), déclaré dans configuration.yaml
//   - <pac-carte> : carte personnalisée (type: custom:pac-carte) à placer dans un tableau de bord
// Les entités sont retrouvées par leur identifiant unique (adresse Overkiz + état) :
// renommer une entité dans Home Assistant ne casse rien.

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
  retour_nav: '<path d="M15 6l-6 6 6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  reglages: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
};
const ic = (n, c = "currentColor", t = 18) =>
  `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] || ""}</svg>`;
const mi = (n, c) => ic(n, c, 13);
// Icône + texte qui ne se séparent pas au retour à la ligne
const bout = (icone, texte) => `<span class="bout">${icone}${texte}</span>`;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);
const fmt = (v, u = "°") => (num(v) === null ? "–" : `${String(+num(v).toFixed(1)).replace(".", ",")}${u}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const borne = (v, a, b) => Math.min(b, Math.max(a, v));

// Le compteur Hi Kumo compte en dixièmes de kWh (même coefficient que l'app Chauffage)
const COEF_KWH = 0.1;
// Délai avant d'envoyer une consigne réglée avec + / − (on peut appuyer plusieurs fois)
const DELAI_ENVOI = 1500;
// Durée pendant laquelle une valeur envoyée reste affichée en attendant la PAC
const DUREE_ATTENTE = 45000;

const STATUTS = {
  "heat thermo-on": ["En marche · Chauffe", "ok", true],
  "cool thermo-on": ["En marche · Refroidit", "ok", true],
  "heat thermo-off": ["En marche · Consigne atteinte", "attente", false],
  "cool thermo-off": ["En marche · Consigne atteinte", "attente", false],
  "heat demand-off": ["En marche · Pas de demande", "attente", false],
  "cool demand-off": ["En marche · Pas de demande", "attente", false],
};
const ST_ICO = { ok: ["flamme", "#f97316", "hot"], attente: ["sablier", "#cbd5e1", ""], arret: ["marche", "#cbd5e1", ""], alarme: ["alerte", "#fecaca", "err"] };
const LOI = { gradient: "Pente", points: "Points", fix: "Fixe", no: "Aucune" };

const CSS = `
  :host{--bg:#0f172a;--card:#1e293b;--line:#334155;--txt:#f1f5f9;--mut:#94a3b8;--hot:#f97316;--hot2:#fdba74;--eco:#4ade80;
        --err:#fca5a5;--cold:#38bdf8;--cold2:#7dd3fc;display:block;color:var(--txt);font-family:-apple-system,system-ui,sans-serif}
  :host([mode=panneau]){min-height:100vh;background:var(--bg)}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .page{max-width:560px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 12px) 14px calc(env(safe-area-inset-bottom) + 24px)}
  :host([mode=carte]) .page{background:var(--bg);border-radius:var(--ha-card-border-radius,16px);padding:14px;max-width:none}
  button{font-family:inherit;cursor:pointer}
  svg{flex-shrink:0}
  h1{font-size:22px;margin:4px 0 12px}
  .tete{display:flex;align-items:center;gap:8px}.tete h1{flex:1}
  .menu,.retour{width:44px;height:44px;border:none;border-radius:12px;background:var(--card);color:var(--txt);display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .card{background:var(--card);border-radius:16px;padding:14px;margin-bottom:12px}
  .k{color:var(--mut);font-size:12px}.v{font-size:19px;font-weight:600;margin-top:2px}.t{font-size:15px;font-weight:600}
  .grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .mini{background:var(--card);border-radius:12px;padding:10px 4px;text-align:center}
  .mini .k,.res{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.mini .k{justify-content:center;font-size:11px}
  .bout{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
  .ligne{display:flex;justify-content:space-between;align-items:center;gap:10px}
  .ico{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:var(--line)}
  .ico.hot{background:rgba(249,115,22,.16)}.ico.cold{background:rgba(56,189,248,.14)}.ico.eco{background:rgba(74,222,128,.14)}
  .ico.err{background:#7f1d1d}.ico.vac{background:rgba(167,139,250,.16)}
  .alerte{background:#3b1219;border:1px solid #b91c1c;border-radius:16px;padding:14px;margin-bottom:12px;display:flex;gap:12px}
  .alerte b{color:#fecaca}.alerte p{margin:2px 0 0;font-size:13px;color:var(--err);line-height:1.4}
  .inter{width:56px;height:32px;border-radius:99px;border:none;background:#475569;position:relative;padding:0;flex-shrink:0}
  .inter::after{content:"";position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:#e2e8f0;transition:left .15s}
  .inter.on{background:var(--hot)}.inter.on::after{left:28px;background:#fff}
  .inter.bleu.on{background:var(--cold)}.inter.violet.on{background:#8b5cf6}
  .duo{display:flex;gap:8px;margin-top:12px}
  .duo button{flex:1;min-height:44px;border-radius:12px;border:none;background:var(--bg);color:var(--mut);font-size:14px;display:flex;align-items:center;justify-content:center;gap:6px}
  .duo button.act[data-val=heat]{background:var(--hot);color:#1c0a00;font-weight:600}
  .duo button.act[data-val=cool]{background:var(--cold);color:#082f49;font-weight:600}
  .seg{display:flex;background:var(--bg);border-radius:12px;padding:4px;gap:4px;margin-top:6px}
  .seg button{flex:1;min-height:44px;border:none;background:none;color:var(--mut);border-radius:9px;font-size:15px;display:flex;align-items:center;justify-content:center;gap:6px}
  .seg button.act{background:var(--line);color:var(--txt);font-weight:600}
  .seg.hot button.act{background:var(--hot);color:#1c0a00}.seg.hot button.act[data-val=eco]{background:var(--eco);color:#052e16}
  .seg.bleu button.act{background:var(--cold);color:#082f49}
  .lbl{font-size:12px;color:var(--mut);margin-top:12px}
  .section{font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.05em;margin:16px 0 8px}
  .rang{display:flex;align-items:center;gap:12px;width:100%;background:var(--card);border:none;border-radius:16px;padding:14px;margin-bottom:10px;color:var(--txt);text-align:left;font-size:inherit}
  .rang .nom{font-size:16px;font-weight:600}.rang .res{font-size:12px;color:var(--mut);margin-top:2px}
  .rang .gros{font-size:26px;font-weight:300;white-space:nowrap}.rang.inactif{opacity:.55}
  .actuelle{font-size:44px;font-weight:300}.actuelle small{font-size:18px;color:var(--mut)}
  .reg{display:flex;align-items:center;gap:6px}
  .carre{width:44px;height:44px;border-radius:12px;border:none;background:var(--line);color:var(--txt);font-size:20px}
  .rond{width:52px;height:52px;border-radius:50%;border:none;background:var(--line);color:var(--txt);font-size:24px}
  .val{min-width:58px;text-align:center;font-size:20px;font-weight:600}
  .badge{font-size:12px;padding:4px 10px;border-radius:99px;background:var(--line);color:#cbd5e1;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
  .badge.hot{background:rgba(249,115,22,.16);color:var(--hot2)}.badge.cold{background:rgba(56,189,248,.14);color:var(--cold2)}
  .badge.eco{background:rgba(74,222,128,.14);color:var(--eco)}
  .kv{display:flex;justify-content:space-between;font-size:14px;padding:3px 0}.kv span:first-child{color:var(--mut)}.kv span:last-child{font-weight:600}
  .titre-retour{display:flex;align-items:center;gap:8px;margin-bottom:12px}.titre-retour h1{margin:0}
  .apercu{display:grid;grid-template-columns:1fr auto auto;gap:8px 18px;align-items:center;font-size:14px;margin:14px 0;background:var(--bg);border-radius:12px;padding:12px}
  .btn{width:100%;min-height:50px;border:none;border-radius:14px;background:var(--hot);color:#1c0a00;font-size:16px;font-weight:700}
  .btn2{width:100%;min-height:50px;border:1px solid #475569;border-radius:14px;background:none;color:var(--txt);font-size:16px;font-weight:600}
  .lien{background:none;border:none;color:var(--mut);text-decoration:underline;font-size:13px;padding:8px;display:inline-flex;align-items:center;gap:4px}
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

// ===================================================================================
// Base commune : lecture des entités, rendu des trois écrans, commandes
// ===================================================================================
class PacVue extends HTMLElement {
  constructor() {
    super();
    this._carte = null;       // "n:clé:domaine" -> entity_id
    this._vue = "accueil";    // accueil | zone:<n> | ecs
    this._ecoOuvert = false;
    this._ecoReg = null;
    this._attente = {};       // valeurs envoyées, affichées en attendant la PAC
    this._timers = {};
    this._options = {};
    this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    const avant = this._hass;
    this._hass = hass;
    if (!this._carte) { if (!this._chargement) this._chargerCarte(); return; }
    // Ne redessine que si une entité de la PAC a changé
    if (!avant || Object.values(this._carte).some((id) => avant.states[id] !== hass.states[id])) this._rendre();
  }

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
        const dom = e.entity_id.split(".")[0];
        carte[`${m[1]}:${m[2] || dom}:${dom}`] = e.entity_id;
      }
      this._carte = carte;
      this._rendre();
    } catch (err) {
      this.shadowRoot.querySelector("#contenu").innerHTML =
        `<div class="card err">Impossible de lire les entités (${esc(err.message || err)}). Il faut un compte administrateur.</div>`;
    } finally {
      this._chargement = false;
    }
  }

  // --- Accès aux entités : appareil Overkiz (#n), clé d'état, domaine
  _id(n, cle, dom) { return this._carte?.[`${n}:${cle}:${dom}`]; }
  _st(n, cle, dom = "sensor") { const id = this._id(n, cle, dom); return id ? this._hass.states[id] : undefined; }
  _val(n, cle, dom) { return this._st(n, cle, dom)?.state; }
  _nomAppareil(entityId) {
    const dev = this._hass.devices?.[this._hass.entities?.[entityId]?.device_id];
    return (dev?.name_by_user || dev?.name || "").trim();
  }
  // Valeur envoyée récemment, sinon valeur lue
  _avecAttente(cle, lue) {
    const a = this._attente[cle];
    if (!a) return lue;
    if (Date.now() - a.t > DUREE_ATTENTE || (num(lue) !== null && num(lue) === num(a.v)) || lue === a.v) { delete this._attente[cle]; return lue; }
    return a.v;
  }
  _service(dom, svc, entity_id, data = {}) {
    if (!entity_id) { this._toast("Entité introuvable", true); return Promise.resolve(false); }
    return this._hass.callService(dom, svc, { entity_id, ...data })
      .then(() => { this._toast("Commande envoyée ✓"); return true; })
      .catch((e) => { this._toast(e.message || "Échec de la commande", true); return false; });
  }
  // Envoi différé (réglage + / −) : seule la dernière valeur part
  _differer(cle, valeur, envoi) {
    this._attente[cle] = { v: valeur, t: Date.now() };
    clearTimeout(this._timers[cle]);
    this._timers[cle] = setTimeout(() => { this._attente[cle] = { v: valeur, t: Date.now() }; envoi(valeur); }, DELAI_ENVOI);
    this._rendre();
  }
  _plusInfo(entityId) {
    if (entityId) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  // --- Squelette, toast, confirmation
  _squelette() {
    this.shadowRoot.innerHTML = `<style>${CSS}</style>
      <div class="page"><div id="contenu"><div class="card note">Chargement…</div></div></div>
      <div id="voile" class="cache"></div>
      <div id="feuille" class="cache" role="dialog" aria-modal="true" aria-labelledby="f-titre">
        <div class="poignee"></div><h2 id="f-titre"></h2><p id="f-texte"></p>
        <div class="avant"><div><span>Actuellement</span><span id="f-avant"></span></div><div><span>Après</span><span id="f-apres"></span></div></div>
        <button class="btn" id="f-oui">Valider</button><button class="btn2" id="f-non">Annuler</button>
      </div>
      <div id="toast" role="status"></div>`;
    this.shadowRoot.querySelector("#contenu").addEventListener("click", (ev) => this._clic(ev));
  }
  _toast(t, err) {
    const e = this.shadowRoot.querySelector("#toast"); if (!e) return;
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

  // --- Lecture de l'état (comme pac.py dans l'app)
  _pac() {
    const marche = this._avecAttente("marche", this._val(1, "modbus:ControlUnitState", "switch"));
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
      mode: this._avecAttente("mode", this._val(1, "modbus:ControlUnitModeState", "select")) || "heat",
      frequence: num(this._val(1, "modbus:CompressorFrequencyState")),
      exterieur: this._val(1, "modbus:OutdoorAmbientTemperatureState"),
      depart: this._val(1, "modbus:WaterOutletUnitTemperatureState"),
      retour: this._val(1, "modbus:WaterInletUnitTemperatureState"),
      vanne: this._val(1, "modbus:MixingValvePositionState"),
      eco: num(this._avecAttente("eco", this._val(1, "modbus:EcoModeOffsetState", "number"))),
    };
  }
  _zones() {
    return [2, 3].map((n, i) => {
      const id = this._id(n, "climate", "climate");
      const c = id && this._hass.states[id];
      if (!c) return null;
      const a = c.attributes, k = `z${n}`;
      return {
        n, id, num: i + 1,
        nom: this._nomAppareil(id) || a.friendly_name || `Zone ${i + 1}`,
        temperature: a.current_temperature,
        consigne: num(this._avecAttente(`${k}:consigne`, a.temperature)),
        min: num(a.min_temp) ?? 5, max: num(a.max_temp) ?? 30,
        eco: this._avecAttente(`${k}:preset`, a.preset_mode) === "eco",
        auto: this._avecAttente(`${k}:hvac`, c.state) === "auto",
        vacances: this._avecAttente(`${k}:vac`, this._val(n, `modbus:HolidayModeZone${i + 1}State`, "switch")) === "on",
        circuit: this._val(n, `modbus:ControlCircuit${i + 1}State`, "switch"),
        loi: this._val(n, `modbus:ControlHeatingOTCZone${i + 1}State`),
      };
    }).filter(Boolean);
  }
  _ecs() {
    const id = this._id(4, "water_heater", "water_heater"), e = id && this._hass.states[id];
    if (!e) return null;
    return {
      id,
      temperature: e.attributes.current_temperature,
      consigne: num(this._avecAttente("ecs:consigne", e.attributes.temperature)),
      marche: this._avecAttente("ecs:marche", this._val(4, "modbus:ControlDHWState", "switch")) !== "off" && e.state !== "off",
      boost: this._avecAttente("ecs:mode", e.state) === "high_demand",
      al: this._avecAttente("ecs:al", this._val(4, "modbus:ControlAntiLegionellaState", "switch")) === "on",
      alConsigne: num(this._avecAttente("ecs:alc", this._val(4, "modbus:ControlAntiLegionellaSettingTemperatureState", "number"))),
    };
  }
  _infoCircuit(z, p) {
    if (z.num === 1 && num(p.depart) !== null) return { icone: "depart", court: `départ ${fmt(p.depart)}`, libelle: "Eau départ", valeur: fmt(p.depart) };
    if (z.num === 2 && num(p.vanne) !== null) return { icone: "jauge", court: `vanne ${fmt(p.vanne, " %")}`, libelle: "Vanne mélangeuse", valeur: fmt(p.vanne, " %") };
    return null;
  }

  // --- Rendu
  _enTete(titre) {
    if (this._vue === "accueil") {
      const menu = this._estPanneau && this._narrow
        ? `<button class="menu" data-act="menu" aria-label="Menu">${ic("menu")}</button>` : "";
      return `<div class="tete">${menu}<h1>${esc(titre)}</h1></div>`;
    }
    return `<div class="titre-retour"><button class="retour" data-act="aller" data-vue="accueil" aria-label="Retour à l'accueil">${ic("retour_nav", "currentColor", 20)}</button><h1>${esc(titre)}</h1></div>`;
  }

  _rendre() {
    if (!this.shadowRoot.querySelector("#contenu")) this._squelette();
    const c = this.shadowRoot.querySelector("#contenu");
    if (!this._carte) return;
    if (!this._id(1, "modbus:OperationState", "sensor")) {
      c.innerHTML = `<div class="card note">Aucune PAC Hitachi trouvée. Vérifie que l'intégration Overkiz (fork) est chargée.</div>`;
      return;
    }
    const p = this._pac(), zones = this._zones();
    if (this._vue.startsWith("zone:")) {
      const z = zones.find((x) => x.n === +this._vue.slice(5));
      if (z) { c.innerHTML = this._rendreZone(z, p); return; }
      this._vue = "accueil";
    }
    c.innerHTML = this._vue === "ecs" ? this._rendreEcs(this._ecs()) : this._rendreAccueil(p, zones);
  }

  _rendreAccueil(p, zones) {
    const o = this._options, enMarche = p.marche !== "off", ecs = this._ecs();
    const [icoN, icoC, icoCl] = ST_ICO[p.niveau] || ST_ICO.attente;
    const kwh = (n) => { const v = num(this._val(n, "core:ElectricEnergyConsumptionState")); return v === null ? null : v * COEF_KWH; };
    const ecoReg = this._ecoOuvert && this._ecoReg !== null ? this._ecoReg : p.eco;
    const ecsRes = !ecs ? "Ballon non trouvé"
      : `Consigne ${fmt(ecs.consigne)} · ${ecs.boost ? bout(mi("eclair", "#facc15"), "Boost") : ecs.marche ? "Normal" : "Arrêtée"}`
        + (ecs.al ? ` · ${bout(mi("bouclier", "#4ade80"), "Anti-légionelle")}` : "");

    return `${o.titre === "" ? "" : this._enTete(o.titre || "Chauffage")}
      ${p.alarme ? `<div class="alerte"><div class="ico err">${ic("alerte", "#fecaca", 22)}</div><div><b>Alarme ${p.alarme}</b>
        <p>La PAC signale un défaut. Consulte l'écran de la commande ou ton installateur avec ce code.</p></div></div>` : ""}
      <div class="card">
        <div class="ligne" style="justify-content:flex-start">
          <div class="ico ${icoCl}">${ic(icoN, icoC, 22)}</div>
          <div style="flex:1;min-width:0"><div class="t" style="font-size:17px">${esc(p.statut)}</div>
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
        const cons = z.eco && p.eco !== null && z.consigne !== null ? `Vise ${fmt(z.consigne - p.eco)}` : `Consigne ${fmt(z.consigne)}`;
        const res = z.vacances ? bout(mi("valise", "#c4b5fd"), "Vacances")
          : `${cons} · ${z.eco ? bout(mi("lune", "#4ade80"), "Éco") : bout(mi("soleil", "#fdba74"), "Confort")}`
            + ` · ${z.auto ? bout(mi("calendrier", "#cbd5e1"), "Programme") : bout(mi("main", "#cbd5e1"), "Manuel")}`;
        const info = this._infoCircuit(z, p);
        return `<button class="rang ${enMarche ? "" : "inactif"}" data-act="aller" data-vue="zone:${z.n}" aria-label="Détail ${esc(z.nom)}">
          <div class="ico ${z.vacances ? "vac" : z.eco ? "eco" : "hot"}">${icone}</div>
          <div style="flex:1;min-width:0"><div class="nom">${esc(z.nom)}</div><div class="res">${res}</div></div>
          <div style="text-align:right"><div class="gros" style="line-height:1.1">${fmt(z.temperature)}</div>
            ${info ? `<div style="font-size:12px;color:var(--cold2);display:flex;align-items:center;justify-content:flex-end;gap:3px">${ic(info.icone, "#7dd3fc", 12)}${info.court}</div>` : ""}</div>
          ${ic("chevron", "#94a3b8")}</button>`;
      }).join("")}
      ${o.afficher_ecs === false ? "" : `<button class="rang" data-act="aller" data-vue="ecs">
        <div class="ico ${ecs ? "cold" : ""}">${ic("goutte", ecs ? "#38bdf8" : "#cbd5e1", 22)}</div>
        <div style="flex:1;min-width:0"><div class="nom">Eau chaude</div><div class="res">${ecsRes}</div></div>
        <div class="gros">${ecs ? fmt(ecs.temperature) : ""}</div>${ic("chevron", "#94a3b8")}</button>`}

      ${o.afficher_eco === false ? "" : `<div class="section">Confort / Éco</div>
      <div class="card" style="padding:0">
        <button class="rang" data-act="eco-ouvrir" aria-expanded="${this._ecoOuvert}" style="margin:0;background:none">
          <div class="ico eco">${ic("lune", "#4ade80", 22)}</div>
          <div style="flex:1;min-width:0"><div class="nom">Décalage éco</div>
            <div class="res">${zones.map((z) => `${esc(z.nom)} ${z.eco ? "éco" : "confort"}`).join(" · ")}</div></div>
          <div class="gros">${fmt(p.eco)}</div>
          <span style="display:flex;${this._ecoOuvert ? "transform:rotate(90deg)" : ""}">${ic("chevron", "#94a3b8")}</span>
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
              <span style="color:#cbd5e1">${ecoReg === null || z.consigne === null ? "–" : fmt(z.consigne - ecoReg)}</span>`).join("")}</div>
          <button class="btn" data-act="eco-envoi">Envoyer à la PAC</button>
        </div>
      </div>`}
      ${o.afficher_conso === false ? "" : `<div class="card ligne" style="padding:12px 14px;font-size:13px"><span class="k" style="font-size:13px">Conso chauffage / clim (cumul)</span>
        <span style="font-weight:600">${fmt(kwh(9), "")} / ${fmt(kwh(8), "")} kWh</span></div>`}`;
  }

  _rendreZone(z, p) {
    const enChauffe = p.demande && p.marche !== "off";
    const badge = z.vacances ? `<span class="badge">${mi("valise", "#c4b5fd")}Vacances</span>`
      : enChauffe ? `<span class="badge hot">${mi("flamme", "#fdba74")}Chauffe</span>`
      : z.eco ? `<span class="badge eco">${mi("lune", "#4ade80")}Éco</span>` : `<span class="badge hot">${mi("soleil", "#fdba74")}Confort</span>`;
    const info = this._infoCircuit(z, p);
    return `${this._enTete(z.nom)}
      <div class="card">
        <div class="ligne" style="align-items:flex-start">
          <div><div class="k">Température de la pièce</div><div class="actuelle">${fmt(z.temperature, "")}<small>°C</small></div></div>${badge}
        </div>
        <div class="ligne" style="margin-top:12px">
          <div><div class="t">Consigne</div><div class="k">${z.eco && p.eco !== null && z.consigne !== null ? `Vise ${fmt(z.consigne - p.eco)} en éco` : ""}</div></div>
          <div class="reg"><button class="carre" data-act="z-consigne" data-pas="-0.5" aria-label="Baisser la consigne">−</button>
            <div class="val" style="color:var(--hot)">${fmt(z.consigne)}</div>
            <button class="carre" data-act="z-consigne" data-pas="0.5" aria-label="Monter la consigne">+</button></div>
        </div>
      </div>
      <div class="card">
        <div class="k">Mode</div>
        <div class="seg hot"><button data-act="z-preset" data-val="comfort" class="${z.eco ? "" : "act"}">${ic("soleil")}Confort</button>
          <button data-act="z-preset" data-val="eco" class="${z.eco ? "act" : ""}">${ic("lune")}Éco</button></div>
        <div class="lbl">Programmation</div>
        <div class="seg"><button data-act="z-prog" data-val="heat" class="${z.auto ? "" : "act"}">${ic("main")}Manuel</button>
          <button data-act="z-prog" data-val="auto" class="${z.auto ? "act" : ""}">${ic("calendrier")}Programme</button></div>
        <div class="ligne" style="margin-top:14px">
          <div class="ligne" style="justify-content:flex-start"><div class="ico vac" style="width:40px;height:40px">${ic("valise", "#c4b5fd", 20)}</div>
            <div><div class="t">Mode vacances</div><div class="k">Mode absence géré par la PAC</div></div></div>
          <button class="inter violet ${z.vacances ? "on" : ""}" data-act="z-vac" aria-label="Mode vacances" aria-pressed="${z.vacances}"></button>
        </div>
      </div>
      <div class="card">
        <div class="section" style="margin-top:0">Circuit de chauffage</div>
        <div class="kv"><span>État du circuit</span><span>${z.circuit === "on" ? "En marche" : z.circuit === "off" ? "Arrêté" : "–"}</span></div>
        <div class="kv"><span>Loi d'eau</span><span>${esc(LOI[z.loi] || z.loi || "–")}</span></div>
        ${info ? `<div class="kv"><span>${info.libelle}</span><span>${info.valeur}</span></div>` : ""}
      </div>
      <button class="lien" data-act="info" data-id="${z.id}">${mi("reglages", "#94a3b8")}Fiche Home Assistant</button>`;
  }

  _rendreEcs(e) {
    if (!e) return `${this._enTete("Eau chaude")}<div class="card"><h2 style="margin:0 0 8px;font-size:19px">Ballon non trouvé</h2>
      <p class="note" style="font-size:14px;color:#cbd5e1;margin:0">Aucun ballon d'eau chaude n'est exposé par l'intégration Overkiz.</p></div>`;
    return `${this._enTete("Eau chaude")}
      <div class="card">
        <div class="ligne" style="align-items:flex-start"><div><div class="k">Température du ballon</div><div class="actuelle">${fmt(e.temperature, "")}<small>°C</small></div></div>
          <span class="badge cold">${!e.marche ? "Arrêtée" : e.boost ? `${mi("eclair", "#7dd3fc")}Boost` : `${mi("goutte", "#7dd3fc")}En service`}</span></div>
        <div class="ligne" style="margin-top:10px"><div><div class="t">Production d'eau chaude</div><div class="k">Marche / arrêt du ballon</div></div>
          <button class="inter bleu ${e.marche ? "on" : ""}" data-act="e-marche" aria-label="Marche / arrêt de l'eau chaude" aria-pressed="${e.marche}"></button></div>
      </div>
      <div class="card">
        <div class="ligne"><div><div class="t">Consigne</div><div class="k">Entre 30 et 70 °C</div></div>
          <div class="reg"><button class="carre" data-act="e-consigne" data-pas="-1" aria-label="Baisser la consigne d'eau chaude">−</button>
            <div class="val" style="color:var(--cold2)">${fmt(e.consigne)}</div>
            <button class="carre" data-act="e-consigne" data-pas="1" aria-label="Monter la consigne d'eau chaude">+</button></div></div>
        <div class="lbl">Mode</div>
        <div class="seg bleu"><button data-act="e-mode" data-val="on" class="${e.boost ? "" : "act"}">${ic("goutte")}Normal</button>
          <button data-act="e-mode" data-val="high_demand" class="${e.boost ? "act" : ""}">${ic("eclair")}Boost</button></div>
        <div class="note" style="margin-top:8px;font-size:12px">Boost : chauffe rapide ponctuelle, plus gourmande en électricité.</div>
      </div>
      <div class="card">
        <div class="ligne"><div class="ligne" style="justify-content:flex-start"><div class="ico eco" style="width:40px;height:40px">${ic("bouclier", "#4ade80", 20)}</div>
          <div><div class="t">Anti-légionelle</div><div class="k">Montée périodique en température</div></div></div>
          <button class="inter bleu ${e.al ? "on" : ""}" data-act="e-al" aria-label="Anti-légionelle" aria-pressed="${e.al}"></button></div>
        <div class="ligne" style="margin-top:12px"><div style="font-size:14px">Température de désinfection</div>
          <div class="reg"><button class="carre" data-act="e-alc" data-pas="-1" aria-label="Baisser la température anti-légionelle">−</button>
            <div class="val">${fmt(e.alConsigne)}</div>
            <button class="carre" data-act="e-alc" data-pas="1" aria-label="Monter la température anti-légionelle">+</button></div></div>
      </div>
      <button class="lien" data-act="info" data-id="${e.id}">${mi("reglages", "#94a3b8")}Fiche Home Assistant</button>`;
  }

  // --- Actions
  async _clic(ev) {
    const b = ev.target.closest("button"); if (!b || !b.dataset.act) return;
    const p = this._pac();
    const zone = this._vue.startsWith("zone:") ? this._zones().find((x) => x.n === +this._vue.slice(5)) : null;
    const ecs = this._vue === "ecs" ? this._ecs() : null;
    switch (b.dataset.act) {
      case "menu": this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true })); break;
      case "info": this._plusInfo(b.dataset.id); break;
      case "aller":
        this._vue = b.dataset.vue; this._rendre();
        this.shadowRoot.querySelector(".page")?.scrollIntoView?.({ block: "start" });
        break;

      // Accueil
      case "marche": {
        const arreter = p.marche !== "off";
        if (await this._confirmer(arreter ? "Arrêter tout le chauffage ?" : "Démarrer le chauffage ?",
            arreter ? "La PAC s'arrête pour toutes les zones. La maison va se refroidir jusqu'au redémarrage depuis l'app ou la commande murale."
                    : "La PAC redémarre avec le mode et les consignes actuels.",
            p.statut, arreter ? "Arrêtée" : "En marche", arreter ? "Arrêter" : "Démarrer")
            && await this._service("switch", arreter ? "turn_off" : "turn_on", this._id(1, "modbus:ControlUnitState", "switch"))) {
          this._attente.marche = { v: arreter ? "off" : "on", t: Date.now() }; this._rendre();
        }
        break;
      }
      case "mode": {
        const cible = b.dataset.val; if (cible === p.mode) return;
        const nom = (v) => (v === "cool" ? "Froid (rafraîchissement)" : "Chaud (chauffage)");
        if (await this._confirmer(`Passer en mode ${cible === "cool" ? "froid" : "chaud"} ?`, "Le changement s'applique à toute l'installation.",
            nom(p.mode), nom(cible), "Changer")
            && await this._service("select", "select_option", this._id(1, "modbus:ControlUnitModeState", "select"), { option: cible })) {
          this._attente.mode = { v: cible, t: Date.now() }; this._rendre();
        }
        break;
      }
      case "eco-ouvrir": this._ecoOuvert = !this._ecoOuvert; this._ecoReg = p.eco; this._rendre(); break;
      case "eco":
        if (this._ecoReg === null) return;
        this._ecoReg = borne(this._ecoReg + +b.dataset.pas, 1, 10); this._rendre(); break;
      case "eco-envoi": {
        if (this._ecoReg === null || this._ecoReg === p.eco) { this._toast("Aucun changement à envoyer"); return; }
        if (await this._confirmer("Changer le décalage éco sur la PAC ?",
            "Ce réglage est enregistré dans la PAC elle-même. Commande pas encore testée sur ta PAC : vérifie son effet sur la commande murale.",
            fmt(p.eco), fmt(this._ecoReg), "Envoyer")
            && await this._service("number", "set_value", this._id(1, "modbus:EcoModeOffsetState", "number"), { value: this._ecoReg })) {
          this._attente.eco = { v: this._ecoReg, t: Date.now() };
        } else this._ecoReg = p.eco;
        this._rendre();
        break;
      }

      // Zone
      case "z-consigne": {
        if (!zone) return;
        const v = borne((zone.consigne ?? 20) + +b.dataset.pas, zone.min, zone.max);
        this._differer(`z${zone.n}:consigne`, v, (x) => this._service("climate", "set_temperature", zone.id, { temperature: x }));
        break;
      }
      case "z-preset": {
        const v = b.dataset.val; if (!zone || (v === "eco") === zone.eco) return;
        this._attente[`z${zone.n}:preset`] = { v, t: Date.now() }; this._rendre();
        this._service("climate", "set_preset_mode", zone.id, { preset_mode: v });
        break;
      }
      case "z-prog": {
        const v = b.dataset.val; if (!zone || (v === "auto") === zone.auto) return;
        this._attente[`z${zone.n}:hvac`] = { v, t: Date.now() }; this._rendre();
        this._service("climate", "set_hvac_mode", zone.id, { hvac_mode: v });
        break;
      }
      case "z-vac": {
        if (!zone) return;
        const v = zone.vacances ? "off" : "on";
        this._attente[`z${zone.n}:vac`] = { v, t: Date.now() }; this._rendre();
        this._service("switch", v === "on" ? "turn_on" : "turn_off", this._id(zone.n, `modbus:HolidayModeZone${zone.num}State`, "switch"));
        break;
      }

      // Eau chaude
      case "e-marche": {
        if (!ecs) return;
        const arreter = ecs.marche;
        if (await this._confirmer(arreter ? "Arrêter l'eau chaude ?" : "Relancer l'eau chaude ?", "Concerne uniquement le ballon d'eau chaude.",
            arreter ? "En service" : "Arrêtée", arreter ? "Arrêtée" : "En service", arreter ? "Arrêter" : "Relancer")
            && await this._service("switch", arreter ? "turn_off" : "turn_on", this._id(4, "modbus:ControlDHWState", "switch"))) {
          this._attente["ecs:marche"] = { v: arreter ? "off" : "on", t: Date.now() }; this._rendre();
        }
        break;
      }
      case "e-consigne": {
        if (!ecs) return;
        const v = borne((ecs.consigne ?? 50) + +b.dataset.pas, 30, 70);
        this._differer("ecs:consigne", v, (x) => this._service("water_heater", "set_temperature", ecs.id, { temperature: x }));
        break;
      }
      case "e-mode": {
        const v = b.dataset.val; if (!ecs || (v === "high_demand") === ecs.boost) return;
        this._attente["ecs:mode"] = { v, t: Date.now() }; this._rendre();
        this._service("water_heater", "set_operation_mode", ecs.id, { operation_mode: v });
        break;
      }
      case "e-al": {
        if (!ecs) return;
        const v = ecs.al ? "off" : "on";
        this._attente["ecs:al"] = { v, t: Date.now() }; this._rendre();
        this._service("switch", v === "on" ? "turn_on" : "turn_off", this._id(4, "modbus:ControlAntiLegionellaState", "switch"));
        break;
      }
      case "e-alc": {
        if (!ecs) return;
        const v = borne((ecs.alConsigne ?? 70) + +b.dataset.pas, 60, 80);
        this._differer("ecs:alc", v, (x) => this._service("number", "set_value",
          this._id(4, "modbus:ControlAntiLegionellaSettingTemperatureState", "number"), { value: x }));
        break;
      }
    }
  }
}

// ===================================================================================
// Panneau plein écran (menu « Chauffage »)
// ===================================================================================
class PacPanel extends PacVue {
  connectedCallback() { this.setAttribute("mode", "panneau"); this._estPanneau = true; }
  set narrow(v) { this._narrow = v; if (this._carte) this._rendre(); }
  set panel(_) {}
}

// ===================================================================================
// Carte personnalisée (type: custom:pac-carte)
// ===================================================================================
class PacCarte extends PacVue {
  connectedCallback() { this.setAttribute("mode", "carte"); }
  setConfig(config) {
    this._options = { ...(config || {}) };
    if (this._carte) this._rendre();
  }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  static getStubConfig() { return { titre: "Chauffage" }; }
  // Options modifiables avec le crayon de Home Assistant (éditeur visuel)
  static getConfigForm() {
    return {
      schema: [
        { name: "titre", selector: { text: {} } },
        { name: "afficher_ecs", default: true, selector: { boolean: {} } },
        { name: "afficher_eco", default: true, selector: { boolean: {} } },
        { name: "afficher_conso", default: true, selector: { boolean: {} } },
      ],
      computeLabel: (s) => ({
        titre: "Titre (vide : pas de titre)",
        afficher_ecs: "Afficher l'eau chaude",
        afficher_eco: "Afficher le décalage éco",
        afficher_conso: "Afficher la consommation",
      })[s.name],
    };
  }
}

if (!customElements.get("pac-panel")) customElements.define("pac-panel", PacPanel);
if (!customElements.get("pac-carte")) {
  customElements.define("pac-carte", PacCarte);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "pac-carte",
    name: "Chauffage (PAC Hitachi)",
    description: "Accueil, zones et eau chaude de la PAC, comme l'app Chauffage.",
    preview: false,
  });
}
