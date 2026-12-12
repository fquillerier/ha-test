// Spa (Balboa GL8000 + ML700, module ESP32 jacuzzi-balboa ≥ 4.1.0) pour Home Assistant.
// Carte personnalisée « custom:spa-carte » : reprend l'accueil de l'application du module
// (température, prochain bain, Prêt pour…, J'ai fini, réglage du spa, équipements).
//
// Les entités sont retrouvées par leur identifiant unique MQTT (<appareil>_temp, <appareil>_bath…),
// comme la carte PAC : renommer une entité dans Home Assistant ne casse rien. Pour un compte simple (famille),
// qui n'a pas accès à ce registre, la carte part de l'appareil du spa et reconnaît chaque entité à son type,
// sa classe, ses attributs ou son icône ; en dernier recours, les identifiants par défaut sensor.spa_….
//
// Options (toutes facultatives) :
//   equipements: [pump1, pump2, aux, light]   tuiles affichées, dans l'ordre
//   noms: { pump1: "Jets", aux: "Bulles" }      noms des tuiles
//   modes: false                                masque les boutons Standard / Économie / Veille
//   appareil: "spa_simulateur"                  préfixe des identifiants uniques si plusieurs spas

const CLES = {
  temp: "sensor:temp", target: "sensor:targetTemp", ttt: "sensor:timeToTemp", status: "sensor:status",
  display: "sensor:display", lastRead: "sensor:lastRead", bath: "sensor:bath", filtc: "sensor:filtCycles",
  module: "sensor:module", result: "sensor:lastCommand", heater: "binary_sensor:heater",
  filtration: "binary_sensor:filtration", ozone: "binary_sensor:ozone", tempRead: "binary_sensor:tempRead",
  busy: "binary_sensor:busy", mode: "select:mode", pump1: "select:pump1", pump2: "select:pump2", aux: "select:aux",
  light: "switch:light", sleepT: "number:sleepT", finish: "button:finish", flip: "button:flip",
  bathCancel: "button:bathCancel", hvac: "climate:temp",
};
const PAR_DEFAUT = {
  temp: "sensor.spa_temperature", target: "sensor.spa_consigne", ttt: "sensor.spa_temps_de_chauffe",
  status: "sensor.spa_etat", display: "sensor.spa_affichage", lastRead: "sensor.spa_derniere_mesure",
  bath: "sensor.spa_bain", filtc: "sensor.spa_cycles_filtration", module: "sensor.spa_module",
  result: "sensor.spa_derniere_commande", heater: "binary_sensor.spa_chauffe", filtration: "binary_sensor.spa_filtration",
  ozone: "binary_sensor.spa_ozone", tempRead: "binary_sensor.spa_temperature_lue", busy: "binary_sensor.spa_commande_en_cours",
  mode: "select.spa_mode", pump1: "select.spa_pompe_1", pump2: "select.spa_pompe_2", aux: "select.spa_blower",
  light: "switch.spa_eclairage", sleepT: "number.spa_consigne_hors_gel", finish: "button.spa_j_ai_fini",
  flip: "button.spa_inverser_affichage", bathCancel: "button.spa_annuler_bain", hvac: "climate.spa_thermostat",
};
const MODES = ["Standard", "Économie", "Veille"];
const NOMS = { pump1: "Pompe 1", pump2: "Pompe 2", aux: "Blower", light: "Éclairage" };
const DELAI_ENVOI = 1500;       // consigne réglée avec + / − : envoi après la dernière touche
const ATTENTE = 45000;          // durée max de l'orange en attendant le spa
const ERREURS = {
  busy: "Des commandes sont encore en cours, réessayez", standby: "Spa en arrêt temporaire (Standby)",
  nopanel: "Signal de sélection non détecté, commandes désactivées", "mode unknown": "Mode actuel encore inconnu",
  "bad values": "Bain refusé : vérifiez la date et la température", "time unknown": "Heure du module inconnue",
  "no code": "Code de la touche inconnu", "out of range": "Valeur hors limites",
};

const IC = {
  lune: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  inverser: '<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>',
  retour: '<path d="m15 18-6-6 6-6"/>',
  alerte: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
};
const ic = (n, t = 16) =>
  `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);
const deg = (v, d = 1) => (num(v) === null ? "–" : (+v).toFixed(d).replace(".", ","));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const p2 = (n) => String(n).padStart(2, "0");
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
function quand(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000), n = new Date(), hm = p2(d.getHours()) + ":" + p2(d.getMinutes());
  const j = (a) => new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const dd = Math.round((j(d) - j(n)) / 86400000);
  if (dd === 0) return "aujourd'hui à " + hm;
  if (dd === 1) return "demain à " + hm;
  if (dd === -1) return "hier à " + hm;
  return `${JOURS[d.getDay()]} ${p2(d.getDate())}/${p2(d.getMonth() + 1)} à ${hm}`;
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const CSS = `
:host{--bg:#f4f6f5;--card:#fff;--text:#10201f;--muted:#52625f;--line:#e1e8e6;--accent:#0f6b5f;--accent-bg:#dff0ec;
  --on-acc:#fff;--warm:#c2561f;--warm-bg:#fdeee6;--warn:#8a5a00;--warn-bg:#fbf1d6;--seg:#e7edeb;--chip:#10201f;--chip-tx:#fff;
  --fin:#7a4cc2;--fin-bg:#f5effd;--fin-line:#d9c8f2;--hi:#c2362c;
  display:block;color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.4}
:host(.dark){--bg:#0f1615;--card:#18221f;--text:#e8efed;--muted:#9aaca7;--line:#283531;--accent:#4fc3ad;--accent-bg:#173a34;
  --on-acc:#062019;--warm:#ff9a6b;--warm-bg:#3a1f12;--warn:#f0b14a;--warn-bg:#33270c;--seg:#1f2b28;--chip:#e8efed;--chip-tx:#0f1615;
  --fin:#c4a8f0;--fin-bg:#2a2140;--fin-line:#4a3a6a;--hi:#ff7a6b}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.racine{background:var(--bg);border-radius:var(--ha-card-border-radius,16px);padding:12px;display:flex;flex-direction:column;gap:12px;position:relative}
button{font:inherit;color:inherit;cursor:pointer}
.carte{background:var(--card);border-radius:20px;padding:16px}
.label{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.hero{display:grid;grid-template-columns:132px 1fr;gap:14px;align-items:center}
.anneau{position:relative;width:132px;height:132px}
.anneau svg{transform:rotate(-90deg)}
.anneau .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.anneau b{font-size:34px;font-weight:800;letter-spacing:-1px}
.anneau.tirets b{color:var(--muted);letter-spacing:3px;font-size:28px}
.anneau span{font-size:13px;color:var(--muted)}
.bain b{display:block;font-size:22px;font-weight:800;line-height:1.15;margin:2px 0 4px}
.bain .s{font-size:14px;color:var(--muted)}
.bain .m{font-size:13px;font-weight:700;margin-top:6px}
.btns{display:flex;gap:8px;margin-top:14px}
.btn{min-height:48px;border-radius:16px;border:1px solid var(--line);background:none;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 8px;white-space:nowrap;flex:1}
.btn.go{background:var(--accent);border-color:var(--accent);color:var(--on-acc);flex:1.3}
.btn.fini{background:var(--fin-bg);border-color:var(--fin-line);color:var(--fin)}
.btn.pend,.tuile.pend,.mode.pend{background:var(--warm-bg)!important;border-color:var(--warm)!important;color:var(--warm)!important}
.puces{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.puce{font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px}
.puce.ch{background:var(--warm-bg);color:var(--warm)}.puce.fi{background:var(--warn-bg);color:var(--warn)}
.puce.o3{background:var(--accent-bg);color:var(--accent)}.puce.cmd{background:var(--warm-bg);color:var(--warm)}
.err{display:flex;gap:10px;align-items:center;background:var(--warn-bg);color:var(--warn);font-weight:700}
.tete{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pastille{font-size:12px;font-weight:800;padding:4px 10px;border-radius:12px;background:var(--accent-bg);color:var(--accent);text-align:right;max-width:64%}
.pastille.pend{background:var(--warm-bg);color:var(--warm)}
.modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:12px}
.mode{min-height:44px;border-radius:14px;border:1px solid var(--line);background:none;font-weight:600}
.mode.on{background:var(--chip);border-color:var(--chip);color:var(--chip-tx)}
.consigne{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px}
.pas{width:64px;height:56px;border-radius:16px;border:1px solid var(--line);background:none;font-size:26px;flex:none}
.val{display:flex;flex-direction:column;align-items:center}
.val b{font-size:34px;font-weight:800;letter-spacing:-1px;line-height:1.1}
.val b.pend{color:var(--warm)}
.val span{font-size:12px;color:var(--muted)}
.lien{display:flex;align-items:center;gap:8px;width:100%;margin-top:12px;padding:12px 0 2px;border:0;border-top:1px solid var(--line);background:none;color:var(--accent);font-weight:700;font-size:14px;text-align:left}
.tuiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}
.tuile{min-height:76px;border-radius:18px;border:1px solid var(--line);background:none;text-align:left;padding:12px;display:flex;flex-direction:column;justify-content:space-between}
.tuile b{font-size:16px}.tuile span{font-size:13px;color:var(--muted)}
.tuile.on{background:var(--accent);border-color:var(--accent);color:var(--on-acc)}.tuile.on span{color:var(--on-acc);opacity:.85}
.sous{display:flex;align-items:center;gap:10px}
.sous h2{margin:0;font-size:22px;font-weight:800;flex:1}
.rond{width:44px;height:44px;border-radius:14px;border:0;background:var(--card);display:flex;align-items:center;justify-content:center}
.creneaux{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px}
.creneau{border:1px solid var(--line);background:none;border-radius:14px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;font-size:13px}
.creneau b{font-size:15px}.creneau.on{background:var(--accent-bg);border-color:var(--accent);color:var(--accent)}
.champs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.champ{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}
.champ input,.champ select{font:inherit;font-size:16px;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:46px;width:100%}
.res{margin-top:12px;font-size:14px}.res.tard{color:var(--hi)}
.fond{position:absolute;inset:0;background:rgba(16,32,31,.45);border-radius:var(--ha-card-border-radius,16px);display:flex;align-items:flex-end;z-index:5}
.feuille{width:100%;background:var(--card);border-radius:24px 24px var(--ha-card-border-radius,16px) var(--ha-card-border-radius,16px);padding:16px 18px 18px;display:flex;flex-direction:column;gap:12px}
.feuille .t{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:800}
.feuille .ico{width:40px;height:40px;border-radius:12px;background:var(--fin-bg);color:var(--fin);display:flex;align-items:center;justify-content:center}
.feuille ul{list-style:none;margin:0;padding:0;font-size:14px;line-height:1.6}.feuille li.no{color:var(--muted)}
.feuille .btn{flex:none;width:100%}.feuille .btn.ok{background:var(--fin);border-color:var(--fin);color:#fff}
:host(.dark) .feuille .btn.ok{color:#1a1030}.feuille .btn.non{border:0;color:var(--muted)}
.toast{position:absolute;left:12px;right:12px;bottom:12px;background:var(--chip);color:var(--chip-tx);border-radius:14px;padding:12px 14px;font-size:14px;z-index:6;text-align:center}
.absent{padding:16px;color:var(--muted)}
`;

class SpaCarte extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._vue = "accueil";
    this._pend = {};           // actions en attente du spa (orange)
    this._ids = null;           // clé -> entity_id
    this._voulue = null;        // consigne réglée avec + / −
    this._feuille = false;
    this._toast = null;
    this._resAt = null;
    this._form = null;          // formulaire Prêt pour…
  }

  setConfig(config) { this._config = config || {}; }
  getCardSize() { return 9; }
  static getStubConfig() { return {}; }

  set hass(hass) {
    const premier = !this._hass;
    this._hass = hass;
    this.classList.toggle("dark", !!(hass.themes && hass.themes.darkMode));
    if (premier) this._trouver();
    this._suivreResultat();
    this._majPend();
    if (!this._saisie) this._rendre();
  }

  // ---------------------------------------------------------------- entités
  async _trouver() {
    const ids = { ...PAR_DEFAUT };
    let trouve = false;
    // 1. administrateur : registre des entités, par identifiant unique MQTT
    try {
      const liste = await this._hass.callWS({ type: "config/entity_registry/list" });
      const par = {};   // préfixe d'appareil -> { clé: entity_id }
      for (const e of liste) {
        if (e.platform !== "mqtt" || !e.unique_id) continue;
        const dom = e.entity_id.split(".")[0];
        for (const [k, v] of Object.entries(CLES)) {
          const [d, uid] = v.split(":");
          if (d === dom && e.unique_id.endsWith("_" + uid)) {
            const pre = e.unique_id.slice(0, -uid.length - 1);
            (par[pre] = par[pre] || {})[k] = e.entity_id;
          }
        }
      }
      const voulu = this._config.appareil;
      const pre = voulu && par[voulu] ? voulu : Object.keys(par).find((p) => par[p].bath && par[p].temp);
      if (pre) { Object.assign(ids, par[pre]); trouve = true; }
    } catch (e) { /* compte simple (famille) : le registre complet est réservé aux administrateurs */ }
    // 2. compte simple : l'appareil du spa (celui du capteur « Bain programmé », seul à porter cmd_topic),
    //    puis chaque entité reconnue à son type, sa classe, ses attributs ou son icône
    if (!trouve) Object.assign(ids, this._parAppareil());
    this._ids = ids;
    this._rendre();
  }
  _parAppareil() {
    const h = this._hass, reg = h.entities || {}, out = {};
    const bain = Object.values(h.states).find((s) => s.entity_id.startsWith("sensor.") && s.attributes && s.attributes.cmd_topic);
    if (!bain) return out;
    const dev = reg[bain.entity_id] && reg[bain.entity_id].device_id;
    if (!dev) return { bath: bain.entity_id };
    const ents = Object.values(reg).filter((e) => e.device_id === dev && h.states[e.entity_id]).map((e) => h.states[e.entity_id]);
    const a = (s, k) => (s.attributes || {})[k];
    const nom = (s) => String(a(s, "friendly_name") || "").toLowerCase();
    const opt = (s) => (a(s, "options") || []).join(";");
    const regles = {
      bath: (s) => s.entity_id === bain.entity_id,
      status: (s, d) => d === "sensor" && a(s, "code") !== undefined && a(s, "standby") !== undefined,
      filtc: (s, d) => d === "sensor" && a(s, "f1_start") !== undefined,
      module: (s, d) => d === "sensor" && a(s, "variant") !== undefined,
      result: (s, d) => d === "sensor" && (a(s, "icon") === "mdi:console" || (a(s, "cmd") !== undefined && a(s, "ok") !== undefined)),
      lastRead: (s, d) => d === "sensor" && a(s, "device_class") === "timestamp",
      ttt: (s, d) => d === "sensor" && a(s, "device_class") === "duration",
      display: (s, d) => d === "sensor" && a(s, "icon") === "mdi:message-alert-outline",
      target: (s, d) => d === "sensor" && a(s, "device_class") === "temperature" && nom(s).includes("consigne"),
      temp: (s, d) => d === "sensor" && a(s, "device_class") === "temperature" && !nom(s).includes("consigne"),
      heater: (s, d) => d === "binary_sensor" && a(s, "device_class") === "heat",
      filtration: (s, d) => d === "binary_sensor" && a(s, "device_class") === "running" && nom(s).includes("filtr"),
      ozone: (s, d) => d === "binary_sensor" && a(s, "device_class") === "running" && !nom(s).includes("filtr"),
      tempRead: (s, d) => d === "binary_sensor" && a(s, "icon") === "mdi:thermometer-check",
      busy: (s, d) => d === "binary_sensor" && a(s, "icon") === "mdi:timer-sand",
      mode: (s, d) => d === "select" && opt(s).includes("Veille"),
      aux: (s, d) => d === "select" && !opt(s).includes("Veille") && a(s, "icon") === "mdi:weather-windy",
      pump1: (s, d) => d === "select" && !opt(s).includes("Veille") && a(s, "icon") !== "mdi:weather-windy" && /1/.test(nom(s)),
      pump2: (s, d) => d === "select" && !opt(s).includes("Veille") && a(s, "icon") !== "mdi:weather-windy" && /2/.test(nom(s)),
      light: (s, d) => d === "switch",
      sleepT: (s, d) => d === "number",
      finish: (s, d) => d === "button" && a(s, "icon") === "mdi:weather-night",
      flip: (s, d) => d === "button" && a(s, "icon") === "mdi:swap-vertical",
      bathCancel: (s, d) => d === "button" && a(s, "icon") === "mdi:calendar-remove",
      hvac: (s, d) => d === "climate",
    };
    for (const [k, f] of Object.entries(regles)) {
      const s = ents.find((x) => f(x, x.entity_id.split(".")[0]));
      if (s) out[k] = s.entity_id;
    }
    return out;
  }
  _id(k) { return (this._ids || PAR_DEFAUT)[k]; }
  _st(k) { return this._hass && this._hass.states[this._id(k)]; }
  _v(k) { const s = this._st(k); return s ? s.state : null; }
  _a(k) { const s = this._st(k); return (s && s.attributes) || {}; }
  _on(k) { return this._v(k) === "on"; }
  _appel(dom, svc, data) {
    return this._hass.callService(dom, svc, data).catch((e) => this._afficher("Échec : " + (e.message || e)));
  }
  _bouton(k) { return this._appel("button", "press", { entity_id: this._id(k) }); }
  _cmd(obj) {
    const topic = this._a("bath").cmd_topic;
    if (!topic) { this._afficher("Sujet de commande du spa inconnu"); return Promise.resolve(); }
    return this._appel("mqtt", "publish", { topic, payload: JSON.stringify(obj) });
  }

  // ---------------------------------------------------------------- retours du spa
  _suivreResultat() {
    const a = this._a("result");
    if (!a.at || a.at === this._resAt) return;
    const neuf = this._resAt !== null;
    this._resAt = a.at;
    if (neuf && a.ok === false) this._afficher(ERREURS[a.msg] || "Commande refusée : " + a.msg);
    if (neuf && a.ok === false) this._pend = {};
  }
  _afficher(t) {
    this._toast = t;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { this._toast = null; this._rendre(); }, 3000);
    this._rendre();
  }
  _attendre(k, fini, extra = {}) {   // orange jusqu'à fini() ou ATTENTE
    this._pend[k] = { t: Date.now(), fini, ...extra };
    clearTimeout(this._pendT);
    this._pendT = setTimeout(() => { this._majPend(); this._rendre(); }, ATTENTE + 100);
    this._rendre();
  }
  _majPend() {
    for (const [k, p] of Object.entries(this._pend)) {
      if (Date.now() - p.t > ATTENTE || (Date.now() - p.t > 1500 && p.fini())) delete this._pend[k];
    }
  }

  // ---------------------------------------------------------------- rendu
  _rendre() {
    if (!this._hass) return;
    const r = this.shadowRoot;
    if (!this._st("temp") && !this._st("bath")) {
      r.innerHTML = `<style>${CSS}</style><div class="racine"><div class="carte absent">Spa introuvable : le module (≥ 4.1.0) ou le simulateur n'a pas encore publié ses entités MQTT.</div></div>`;
      return;
    }
    const corps = this._vue === "pret" ? this._pret() : this._accueil();
    r.innerHTML = `<style>${CSS}</style><div class="racine">${corps}${this._feuille ? this._fini() : ""}${this._toast ? `<div class="toast">${esc(this._toast)}</div>` : ""}</div>`;
    this._brancher();
  }

  _bainActif() {
    const a = this._a("bath");
    return this._v("bath") && this._v("bath") !== "aucun" && a.ready_ts ? a : null;
  }

  _accueil() {
    const lu = this._on("tempRead"), t = num(this._v("temp")), cible = num(this._v("target"));
    const chauffe = this._on("heater"), bain = this._bainActif(), now = Date.now() / 1000;
    const prog = lu && t !== null && cible ? Math.max(0.04, Math.min(1, (t - 15) / Math.max(1, cible - 15))) : 0;
    const R = 58, C = 2 * Math.PI * R;
    const anneau = `<div class="anneau${lu ? "" : " tirets"}"><svg width="132" height="132"><circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--line)" stroke-width="12"/>
      ${lu ? `<circle cx="66" cy="66" r="${R}" fill="none" stroke="${chauffe ? "var(--warm)" : "var(--accent)"}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C * prog} ${C}"/>` : ""}</svg>
      <div class="c"><b>${lu && t !== null ? deg(t) + "°" : "----"}</b><span>sur ${deg(cible)}°</span></div></div>`;
    let titre, sous;
    if (bain) {
      titre = cap(quand(bain.ready_ts));
      sous = (this._v("bath") === "prévu" ? "Mise en route " + quand(bain.start_ts) : now < bain.ready_ts ? "Mise en route faite" : "Remise en veille " + quand(bain.back_ts)) + " · " + deg(bain.goal) + " °C";
    } else { titre = "Aucun bain prévu"; sous = "Touchez « Prêt pour… » pour en programmer un"; }
    const der = this._v("lastRead"), derTs = der && der !== "unknown" ? Date.parse(der) / 1000 : 0;
    const mesure = !lu && t !== null && derTs ? `<div class="m">Dernière mesure : ${deg(t)} °C · ${quand(derTs)}</div>` : "";
    const fin = this._pend.finish;
    const puces = [chauffe && '<span class="puce ch">Chauffe</span>', this._on("filtration") && '<span class="puce fi">Filtration</span>',
      this._on("ozone") && '<span class="puce o3">O3</span>', this._on("busy") && '<span class="puce cmd">Commande en cours</span>'].filter(Boolean).join("");
    const msg = this._v("display");
    const erreur = msg && !["-", "unknown", "unavailable"].includes(msg) ? `<div class="carte err">${ic("alerte", 20)}<span>Message du spa : ${esc(msg)}</span></div>` : "";
    return `<div class="carte"><div class="hero">${anneau}<div class="bain"><div class="label">Prochain bain</div><b>${esc(titre)}</b><div class="s">${esc(sous)}</div>${mesure}</div></div>
      <div class="btns"><button class="btn go" data-a="pret">${bain ? "Modifier" : "Prêt pour…"}</button>${bain ? '<button class="btn" data-a="annuler">Annuler</button>' : ""}
      <button class="btn fini${fin ? " pend" : ""}" data-a="fini">${fin ? "Mise en veille…" : ic("lune") + "J'ai fini"}</button></div>
      ${puces ? `<div class="puces">${puces}</div>` : ""}</div>${erreur}${this._reglage()}${this._equipements()}`;
  }

  _reglage() {
    const mode = MODES.indexOf(this._v("mode")), pm = this._pend.mode;
    const etat = pm ? "Passage en " + MODES[pm.m] + "…" : this._v("status") || "";
    const cible = num(this._v("target")), aff = this._voulue !== null ? this._voulue : cible;
    const pc = this._pend.consigne || this._voulue !== null;
    const hg = num(this._a("bath").sleep_t) || num(this._v("sleepT"));
    const sous = mode === 2 && aff !== null && hg && Math.abs(aff - hg) < 0.05 ? "consigne hors-gel" : "consigne";
    const modes = this._config.modes === false ? "" : `<div class="modes">${MODES.map((n, i) =>
      `<button class="mode${i === mode && !pm ? " on" : ""}${pm && pm.m === i ? " pend" : ""}" data-m="${i}">${n}</button>`).join("")}</div>`;
    return `<div class="carte"><div class="tete"><span class="label">Réglage du spa</span><span class="pastille${pm ? " pend" : ""}">${esc(etat)}</span></div>${modes}
      <div class="consigne"><button class="pas" data-d="-0.5" aria-label="Baisser la consigne">−</button>
      <div class="val"><b class="${pc ? "pend" : ""}">${deg(aff)} °C</b><span>${sous}</span></div>
      <button class="pas" data-d="0.5" aria-label="Monter la consigne">+</button></div>
      <button class="lien" data-a="inverser">${ic("inverser")}Inverser l'affichage du spa</button></div>`;
  }

  _equipements() {
    const liste = (this._config.equipements || ["pump1", "pump2", "aux", "light"]).filter((k) => this._st(k));
    if (!liste.length) return "";
    const noms = { ...NOMS, ...(this._config.noms || {}) };
    const tuiles = liste.map((k) => {
      const on = k === "light" ? this._on("light") : this._v(k) !== "Arrêt" && this._v(k) !== null;
      const pend = this._pend["eq_" + k];
      const txt = pend ? "…" : k === "light" ? (on ? "Allumé" : "Éteint") : on ? (k === "pump1" && this._on("filtration") ? "En marche · filtration" : "En marche") : k === "aux" ? "Arrêté" : "Arrêtée";
      return `<button class="tuile${on ? " on" : ""}${pend ? " pend" : ""}" data-eq="${k}"><b>${esc(noms[k])}</b><span>${txt}</span></button>`;
    }).join("");
    return `<div class="carte"><span class="label">Équipements</span><div class="tuiles">${tuiles}</div></div>`;
  }

  // ---------------------------------------------------------------- Prêt pour…
  _initForm() {
    const d = new Date(Date.now() + 86400000);
    const cible = num(this._v("target"));
    this._form = { jour: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, heure: "18:00",
      but: cible && cible >= 30 ? Math.round(cible * 2) / 2 : 37, apres: 48 };
  }
  _calcul() {
    const f = this._form, a = this._a("bath"), now = Date.now() / 1000;
    const at = f.jour && f.heure ? new Date(`${f.jour}T${f.heure}:00`).getTime() / 1000 : 0;
    const T0 = num(this._v("temp")) ?? num(a.last_temp);
    const heat = num(a.heat_rate) || 60 / 45, cool = num(a.cool_rate) || 0, goal = +f.but;
    if (T0 === null) return { msg: "Température de l'eau pas encore lue : calcul impossible pour le moment." };
    if (!at || at <= now) return { msg: "Choisissez une date à venir." };
    let start = at;
    for (let i = 0; i < 8; i++) { const Ts = T0 - (cool * Math.max(0, start - now)) / 3600; start = at - (Math.max(0, goal - Ts) / heat) * 3600 - 1800; }
    start = Math.floor(start / 900) * 900;
    if (start <= now) {
      const pret = Math.ceil((now + (Math.max(0, goal - T0) / heat) * 3600) / 900) * 900;
      if (pret > at) return { at, start: Math.ceil(now), tard: true, msg: `Trop tard pour ${quand(at)} : l'eau est à ${deg(T0)} °C. Mise en route dès maintenant, prêt ${quand(pret)} environ.` };
      return { at, start: Math.ceil(now), msg: `Votre spa commencera la mise en route dès maintenant pour être prêt ${quand(at)} (${deg(goal)} °C).` };
    }
    return { at, start, msg: `Votre spa commencerait la mise en route ${quand(start)} pour être prêt ${quand(at)} (${deg(goal)} °C).` };
  }
  _creneaux() {
    const n = new Date(), L = [];
    const add = (l, dd, h) => {
      const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + dd, h, 0, 0);
      if (d - n < 3600000) return;
      const v = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      if (!L.some((x) => x.v === v && x.h === h)) L.push({ l, v, h });
    };
    add("Ce soir", 0, 21); add("Demain", 1, 18);
    const DL = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
    [[5, 19], [6, 10], [6, 18], [0, 10], [0, 18]].forEach(([j, h]) => { const dd = (j - n.getDay() + 7) % 7; add(dd === 0 ? "Aujourd'hui" : dd === 1 ? "Demain" : DL[j], dd, h); });
    return L.slice(0, 6);
  }
  _pret() {
    if (!this._form) this._initForm();
    const f = this._form, act = this._bainActif();
    const creneaux = this._creneaux().map((x) => `<button class="creneau${f.jour === x.v && f.heure === p2(x.h) + ":00" ? " on" : ""}" data-j="${x.v}" data-h="${x.h}"><span>${x.l}</span><b>${p2(x.h)}:00</b></button>`).join("");
    const buts = []; for (let t = 30; t <= 40; t += 0.5) buts.push(`<option value="${t}"${t === +f.but ? " selected" : ""}>${deg(t)} °C</option>`);
    const apres = [12, 24, 48].map((h) => `<option value="${h}"${h === +f.apres ? " selected" : ""}>${h} h</option>`).join("");
    let res, bouton;
    if (act) {
      res = { msg: (this._v("bath") === "prévu" ? `Votre spa commencera la mise en route ${quand(act.start_ts)} pour être prêt ${quand(act.ready_ts)}` : `Mise en route faite : spa prêt ${quand(act.ready_ts)}`) + ` (${deg(act.goal)} °C). Remise en veille ${quand(act.back_ts)}.` };
      bouton = `<button class="btn" data-a="annuler">Annuler le bain</button>`;
    } else {
      res = this._calcul();
      bouton = `<button class="btn go${this._pend.bath ? " pend" : ""}" data-a="activer"${res.start ? "" : " disabled"}>${this._pend.bath ? "Envoi…" : "Activer"}</button>`;
    }
    return `<div class="sous"><button class="rond" data-a="retour" aria-label="Retour">${ic("retour", 20)}</button><h2>Prêt pour…</h2></div>
      <div class="carte"><span class="label">${act ? "Bain programmé" : "Quand ?"}</span>${act ? "" : `<div class="creneaux">${creneaux}</div>
      <div class="champs"><label class="champ">Jour<input type="date" data-f="jour" value="${f.jour}"></label><label class="champ">Heure<input type="time" data-f="heure" value="${f.heure}"></label>
      <label class="champ">Température<select data-f="but">${buts.join("")}</select></label><label class="champ">Remise en veille après<select data-f="apres">${apres}</select></label></div>`}
      <div class="res${res.tard ? " tard" : ""}">${esc(res.msg || "")}</div><div class="btns">${bouton}</div></div>`;
  }

  // ---------------------------------------------------------------- J'ai fini
  _fini() {
    const L = [];
    const p1 = this._v("pump1");
    if (p1 && p1 !== "Arrêt" && !this._on("filtration") && !this._on("heater")) L.push("pompe 1");
    for (const k of ["pump2", "aux"]) { const v = this._v(k); if (v && v !== "Arrêt") L.push((this._config.noms || {})[k] || NOMS[k].toLowerCase()); }
    if (this._on("light")) L.push("éclairage");
    const hg = num(this._a("bath").sleep_t) || num(this._v("sleepT")) || 26, bain = this._bainActif();
    const li = (t, no) => `<li${no ? ' class="no"' : ""}>${no ? "" : "✓ "}${esc(t)}</li>`;
    return `<div class="fond" data-a="fermer"><div class="feuille"><div class="t"><span class="ico">${ic("lune", 22)}</span>Mettre le spa en veille ?</div><ul>
      ${L.length ? li("Arrêt : " + L.join(", ")) : ""}${li(this._v("mode") === "Veille" ? "Mode Veille (déjà actif)" : "Mode Veille")}
      ${li("Consigne hors-gel : " + deg(hg) + " °C")}${bain ? li("Bain prévu " + quand(bain.ready_ts) + " annulé") : li("Aucun bain programmé", true)}</ul>
      <button class="btn ok" data-a="confirmer">Mettre en veille</button><button class="btn non" data-a="fermer">Annuler</button></div></div>`;
  }

  // ---------------------------------------------------------------- actions
  _brancher() {
    const r = this.shadowRoot;
    r.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", (e) => {
      if (b.classList.contains("fond") && e.target !== b) return;
      this._action(b.dataset.a);
    }));
    r.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => {
      const m = +b.dataset.m;
      if (MODES[m] === this._v("mode") || this._pend.mode) return;
      this._appel("select", "select_option", { entity_id: this._id("mode"), option: MODES[m] });
      this._attendre("mode", () => this._v("mode") === MODES[m] && !this._on("busy"), { m });
    }));
    r.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => {
      const base = this._voulue !== null ? this._voulue : num(this._v("target")) || 37;
      this._voulue = Math.max(26, Math.min(40, base + +b.dataset.d));
      clearTimeout(this._envoiT);
      this._envoiT = setTimeout(() => {
        const t = this._voulue;
        this._voulue = null;
        this._appel("climate", "set_temperature", { entity_id: this._id("hvac"), temperature: t });
        this._attendre("consigne", () => Math.abs((num(this._v("target")) || 0) - t) < 0.05);
      }, DELAI_ENVOI);
      this._rendre();
    }));
    r.querySelectorAll("[data-eq]").forEach((b) => {
      const k = b.dataset.eq;
      let long = null;
      b.addEventListener("pointerdown", () => { long = setTimeout(() => { long = "fait"; this._plusInfo(k); }, 600); });
      b.addEventListener("pointerup", () => { if (long !== "fait") clearTimeout(long); });
      b.addEventListener("click", () => {
        if (long === "fait" || this._pend["eq_" + k]) return;
        const avant = this._v(k);
        if (k === "light") this._appel("switch", "toggle", { entity_id: this._id(k) });
        else this._appel("select", "select_option", { entity_id: this._id(k), option: avant === "Arrêt" ? "Marche" : "Arrêt" });
        this._attendre("eq_" + k, () => this._v(k) !== avant);
      });
    });
    r.querySelectorAll(".creneau").forEach((b) => b.addEventListener("click", () => {
      this._form.jour = b.dataset.j; this._form.heure = p2(+b.dataset.h) + ":00"; this._rendre();
    }));
    r.querySelectorAll("[data-f]").forEach((el) => {
      el.addEventListener("focus", () => { this._saisie = true; });
      el.addEventListener("change", () => { this._form[el.dataset.f] = el.value; this._saisie = false; this._rendre(); });
      el.addEventListener("blur", () => { this._saisie = false; });
    });
  }
  _plusInfo(k) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._id(k) }, bubbles: true, composed: true }));
  }
  _action(a) {
    if (a === "pret") { this._vue = "pret"; this._form = null; }
    else if (a === "retour") this._vue = "accueil";
    else if (a === "fini") { if (!this._pend.finish) this._feuille = true; }
    else if (a === "fermer") this._feuille = false;
    else if (a === "confirmer") {
      this._feuille = false;
      this._bouton("finish");
      this._attendre("finish", () => this._v("mode") === "Veille" && !this._on("busy"));
    } else if (a === "annuler") {
      const b = this._bainActif();
      const txt = b && this._v("bath") === "prévu" ? `Annuler le bain prévu ${quand(b.ready_ts)} ?` : "Annuler le bain ? Le spa repasse en Veille maintenant.";
      if (b && confirm(txt)) { this._bouton("bathCancel"); this._afficher("Bain annulé"); this._vue = "accueil"; }
    } else if (a === "inverser") {
      this._bouton("flip");
      this._afficher("Affichage du spa inversé. Rappuyez pour le remettre à l'endroit.");
    } else if (a === "activer") {
      const res = this._calcul();
      if (!res.start) return;
      this._cmd({ cmd: "bath", start: res.start, at: res.at, back: res.at + this._form.apres * 3600, goal: +this._form.but });
      this._attendre("bath", () => !!this._bainActif());
      setTimeout(() => { if (this._bainActif()) { this._vue = "accueil"; this._afficher("Bain programmé"); } }, 2500);
    }
    this._rendre();
  }
}

if (!customElements.get("spa-carte")) {
  customElements.define("spa-carte", SpaCarte);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "spa-carte", name: "Spa", description: "Spa Balboa (module jacuzzi-balboa) : température, bain, réglage, équipements" });
}
