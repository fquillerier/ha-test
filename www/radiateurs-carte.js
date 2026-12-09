// Radiateurs de Meschers : carte personnalisée (type: custom:radiateurs-carte).
// Reprend la maquette validée : résumé du jour, une carte par radiateur
// (prise, état chauffe / thermostat en pause / éteint, puissance mesurée,
// conso et coût du jour), coût par jour sur 7 jours.
// La configuration (entités de chaque prise) est écrite par gen-radiateurs.py.

const IC = {
  radiateur: '<rect x="3" y="6" width="18" height="11" rx="2"/><path d="M7 6v11M11 6v11M15 6v11M6 20v-3M18 20v-3"/>',
  eclair: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  euro: '<path d="M17 6.5A6.5 6.5 0 1 0 17 17.5M4 10h9M4 14h9"/>',
  marche: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
};
const ic = (n, c = "currentColor", t = 22) =>
  `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);
const fr = (v, d) => (v === null ? "–" : v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const JOURS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

const CSS = `
:host{display:block}
.fond{background:#111318;color:#E8EAF0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;border-radius:var(--ha-card-border-radius,16px);padding:20px 14px 28px;box-sizing:border-box}
.page{max-width:1120px;margin:0 auto;display:flex;flex-direction:column;gap:18px}
p,h1,h2{margin:0}
.entete{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px}
.sur{color:#A0A6B4;font-size:14px;margin-bottom:4px}
h1{font-size:28px;font-weight:700;letter-spacing:-.01em}
.tarif{padding:7px 12px;border-radius:999px;background:#1E222B;color:#C9CEDA;font-size:13px;border:none;font:inherit;font-size:13px;cursor:pointer}
.tarif:hover{background:#262B36}
.resume{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.bloc{background:#1A1D24;border-radius:16px;padding:16px}
.bloc .l{color:#A0A6B4;font-size:13px}
.bloc .v{margin-top:6px;font-size:28px;font-weight:700}
.bloc .v small{font-size:16px;color:#A0A6B4;font-weight:500}
.bloc.cout{background:#2A2112}.bloc.cout .l{color:#F2C27A}.bloc.cout .v{color:#FFD596}
.grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:12px}
.rad{background:#1A1D24;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:14px;border:1px solid #1A1D24;cursor:pointer}
.rad.chauffe{border-color:#5A3F16}
.haut{display:flex;align-items:center;gap:12px}
.pastille{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:#22262F;color:#7D8494}
.chauffe .pastille{background:#3A2A12;color:#F2A33A}.pause .pastille{background:#1C2A3D;color:#8FC1FF}
.nom{flex:1;min-width:0}.nom b{display:block;font-size:16px;font-weight:600}
.etat{font-size:13px;margin-top:2px;color:#A0A6B4}.chauffe .etat{color:#F2A33A}.pause .etat{color:#8FC1FF}.indispo .etat{color:#E57373}
.inter{width:52px;height:30px;border-radius:999px;border:none;padding:3px;background:#3A3F4B;display:flex;justify-content:flex-start;cursor:pointer;flex-shrink:0}
.inter span{width:24px;height:24px;border-radius:50%;background:#fff;display:block}
.on .inter{justify-content:flex-end;background:#5B8FD6}.chauffe .inter{background:#F2A33A}
.inter:disabled{opacity:.4;cursor:default}
.mesures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.m{background:#14171D;border-radius:10px;padding:10px}
.m .l{font-size:12px;color:#A0A6B4}.m .v{margin-top:4px;font-size:16px;font-weight:600}.m .s{margin-top:2px;font-size:11px;color:#A0A6B4}
.m .v.e{color:#FFD596}
.barre{height:6px;border-radius:3px;background:#14171D;overflow:hidden}.barre div{height:6px;background:#F2A33A}
.part{margin-top:-8px;font-size:12px;color:#A0A6B4}
.semaine{background:#1A1D24;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px}
.semaine .t{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}
h2{font-size:17px;font-weight:600}.semaine .t p{font-size:13px;color:#A0A6B4}
.barres{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;height:170px}
.j{display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end}
.j .e{font-size:12px;color:#FFD596}.j .n{font-size:12px;color:#A0A6B4}
.j .b{width:100%;max-width:48px;border-radius:6px 6px 2px 2px;background:#4A5263;min-height:2px}
.j.auj .b{background:#F2A33A}
.note{font-size:12px;color:#A0A6B4}
`;

class RadiateursCarte extends HTMLElement {
  setConfig(config) {
    if (!config || !Array.isArray(config.radiateurs)) throw new Error("radiateurs manquants");
    this._cfg = config;
    this._jours = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    const avant = this._hass;
    this._hass = hass;
    const ids = this._ids();
    if (!avant || ids.some((id) => avant.states[id] !== hass.states[id])) this._rendre();
    const maintenant = Date.now();
    if (!this._stats || maintenant - this._stats > 10 * 60 * 1000) {
      this._stats = maintenant;
      this._chargerSemaine();
    }
  }

  _ids() {
    const c = this._cfg;
    return [c.prix, ...c.radiateurs.flatMap((r) => [r.prise, r.puissance, r.jour])].filter(Boolean);
  }

  _val(id) {
    const s = id && this._hass.states[id];
    return s ? num(s.state) : null;
  }

  _prix() {
    const p = this._val(this._cfg.prix);
    return p === null ? 0.2 : p;
  }

  async _chargerSemaine() {
    const ids = this._cfg.radiateurs.map((r) => r.cumul_energie).filter(Boolean);
    if (!ids.length || !this._hass.callWS) return;
    const debut = new Date();
    debut.setHours(0, 0, 0, 0);
    debut.setDate(debut.getDate() - 6);
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: debut.toISOString(),
        statistic_ids: ids,
        period: "day",
        types: ["change"],
        units: { energy: "kWh" },
      });
      const parJour = {};
      for (const id of ids) {
        for (const p of res[id] || []) {
          const d = new Date(p.start);
          const cle = d.toDateString();
          parJour[cle] = (parJour[cle] || 0) + (num(p.change) || 0);
        }
      }
      this._jours = parJour;
    } catch (e) {
      this._jours = {};
    }
    this._rendre();
  }

  _basculer(id) {
    this._hass.callService("switch", "toggle", { entity_id: id });
  }

  _infos(id) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true }));
  }

  _rendre() {
    if (!this._hass || !this.shadowRoot) return;
    const prix = this._prix();
    const rads = this._cfg.radiateurs.map((r) => {
      const s = this._hass.states[r.prise];
      const dispo = s && s.state !== "unavailable" && s.state !== "unknown";
      const on = s && s.state === "on";
      const w = on ? this._val(r.puissance) : 0;
      const kwh = this._val(r.jour);
      const chauffe = on && w !== null && w > 50;
      const classe = !dispo ? "indispo" : chauffe ? "on chauffe" : on ? "on pause" : "";
      const etat = !dispo ? "Prise injoignable" : chauffe ? "Allumé · chauffe" : on ? "Allumé · thermostat en pause" : "Éteint · prise coupée";
      return { ...r, on, w, kwh, dispo, classe, etat };
    });
    const total = rads.reduce((t, r) => t + (r.kwh || 0), 0);
    const puiss = rads.reduce((t, r) => t + (r.w || 0), 0);
    const nbOn = rads.filter((r) => r.on).length;

    // 7 jours : statistiques enregistrées, aujourd'hui en direct
    const jours = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const kwh = i === 0 ? total : this._jours ? this._jours[d.toDateString()] ?? null : null;
      jours.push({ nom: i === 0 ? "Auj." : JOURS[d.getDay()], kwh, auj: i === 0 });
    }
    const max = Math.max(0.1, ...jours.map((j) => j.kwh || 0));
    const semKwh = jours.reduce((t, j) => t + (j.kwh || 0), 0);
    const manque = jours.some((j) => j.kwh === null);

    this.shadowRoot.innerHTML = `<style>${CSS}</style>
<div class="fond"><div class="page">
  <div class="entete">
    <div><p class="sur">Meschers · Chauffage · aujourd'hui</p><h1>${esc(this._cfg.titre || "Radiateurs")}</h1></div>
    <button class="tarif" data-info="${esc(this._cfg.prix || "")}">Tarif : ${fr(prix, 2)} € / kWh</button>
  </div>
  <div class="resume">
    <div class="bloc"><p class="l">Allumés</p><p class="v">${nbOn} <small>/ ${rads.length}</small></p></div>
    <div class="bloc"><p class="l">Puissance actuelle</p><p class="v">${fr(puiss, 0)} <small>W</small></p></div>
    <div class="bloc"><p class="l">Énergie du jour</p><p class="v">${fr(total, 1)} <small>kWh</small></p></div>
    <div class="bloc cout"><p class="l">Coût du jour</p><p class="v">${fr(total * prix, 2)} €</p></div>
  </div>
  <div class="grille">
    ${rads.map((r, i) => {
      const part = total > 0 && r.kwh !== null ? Math.round((r.kwh / total) * 100) : 0;
      return `<div class="rad ${r.classe}" data-info="${esc(r.puissance || r.prise)}">
      <div class="haut">
        <div class="pastille">${ic("radiateur")}</div>
        <div class="nom"><b>${esc(r.nom)}</b><p class="etat">${r.etat}</p></div>
        <button class="inter" data-prise="${esc(r.prise)}" aria-label="Allumer ou éteindre ${esc(r.nom)}" ${r.dispo ? "" : "disabled"}><span></span></button>
      </div>
      <div class="mesures">
        <div class="m"><p class="l">Mesurée</p><p class="v">${fr(r.w, 0)} W</p><p class="s">max ${fr(r.max, 0)} W</p></div>
        <div class="m"><p class="l">Aujourd'hui</p><p class="v">${fr(r.kwh, 1)} kWh</p></div>
        <div class="m"><p class="l">Coût</p><p class="v e">${fr(r.kwh === null ? null : r.kwh * prix, 2)} €</p></div>
      </div>
      <div class="barre"><div style="width:${part}%"></div></div>
      <p class="part">${part} % de la conso du jour</p>
    </div>`;
    }).join("")}
  </div>
  <div class="semaine">
    <div class="t"><h2>Coût par jour · 7 derniers jours</h2><p>Semaine : ${fr(semKwh, 1)} kWh · ${fr(semKwh * prix, 2)} €</p></div>
    <div class="barres">
      ${jours.map((j) => `<div class="j ${j.auj ? "auj" : ""}">
        <span class="e">${j.kwh === null ? "–" : fr(j.kwh * prix, 2) + " €"}</span>
        <div class="b" style="height:${j.kwh ? Math.round((j.kwh / max) * 110) : 2}px"></div>
        <span class="n">${j.nom}</span></div>`).join("")}
    </div>
    ${manque ? `<p class="note">Les jours sans relevé n'ont pas de valeur : l'historique repart de zéro à chaque redémarrage du serveur de test.</p>` : ""}
  </div>
</div></div>`;

    this.shadowRoot.querySelectorAll("[data-prise]").forEach((b) =>
      b.addEventListener("click", (e) => { e.stopPropagation(); this._basculer(b.dataset.prise); }));
    this.shadowRoot.querySelectorAll("[data-info]").forEach((el) =>
      el.addEventListener("click", () => el.dataset.info && this._infos(el.dataset.info)));
  }

  getCardSize() { return 14; }
  getGridOptions() { return { columns: "full", rows: "auto" }; }
}

if (!customElements.get("radiateurs-carte")) {
  customElements.define("radiateurs-carte", RadiateursCarte);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "radiateurs-carte", name: "Radiateurs Meschers", description: "Prises-radiateurs : état, conso et coût" });
}
