// Betosoft Academy — beheerscherm
import { uitnodigingHtml, koppelKopieer } from "/gemeen.js"
import { matrix, deelnemerDetail } from "/leerlijn.js"
const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]

const esc = (v) =>
  v === null || v === undefined ? "" : String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

// ---------- Opmaak (Belgische notatie) ----------
const euro = (n) => (n === null || n === undefined ? "prijs niet ingesteld" : new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR" }).format(Number(n)))
function datum(v) {
  if (!v) return "—"
  const s = String(v).slice(0, 10)
  const [j, m, d] = s.split("-")
  return `${d}.${m}.${j}`
}
function tijdstip(v) {
  if (!v) return "—"
  const d = new Date(v)
  const p = (n) => String(n).padStart(2, "0")
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const vandaag = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const periodeTekst = (p, maanden) =>
  p === "maand" ? "per maand" : p === "jaar" ? "per jaar" : maanden ? `eenmalig, ${maanden} maanden toegang` : "eenmalig, onbeperkt"
const typeTekst = { module: "module", traject: "traject", abonnement: "abonnement" }

function rechtStatus(r) {
  if (r.status === "ingetrokken") return `<span class="status s-afwijking">ingetrokken</span>`
  if (r.status === "gepauzeerd") return `<span class="status s-indicatief">gepauzeerd</span>`
  if (r.start_datum > vandaag()) return `<span class="status s-concept">start ${datum(r.start_datum)}</span>`
  if (r.eind_datum && r.eind_datum < vandaag()) return `<span class="status s-afwijking">verlopen</span>`
  if (r.dagen_resterend !== null && r.dagen_resterend !== undefined && r.dagen_resterend <= 14)
    return `<span class="status s-aandacht">loopt af over <span class="mono">${r.dagen_resterend}</span> d</span>`
  return `<span class="status s-conform">actief</span>`
}
function aanvraagStatus(s) {
  return {
    nieuw: `<span class="status s-concept">nieuw</span>`,
    gefactureerd: `<span class="status s-aandacht">gefactureerd, wacht op activatie</span>`,
    geactiveerd: `<span class="status s-conform">geactiveerd</span>`,
    geweigerd: `<span class="status s-afwijking">geweigerd</span>`,
  }[s] ?? esc(s)
}

// ---------- Communicatie ----------
async function api(pad, { methode = "GET", data } = {}) {
  const opties = { method: methode, credentials: "same-origin", headers: {} }
  if (methode !== "GET") {
    opties.headers["content-type"] = "application/json"
    opties.headers["x-academie"] = "1"
    opties.body = JSON.stringify(data ?? {})
  }
  const res = await fetch(pad, opties)
  let body = {}
  try {
    body = await res.json()
  } catch {}
  if (res.status === 401) {
    location.href = `/aanmelden/?terug=${encodeURIComponent("/beheer/" + location.hash)}`
    throw new Error("Niet aangemeld")
  }
  if (!res.ok) throw new Error(body.fout || `Fout ${res.status}`)
  return body
}

let toastTimer
function toast(tekst, isFout = false) {
  let el = $(".toast")
  if (!el) {
    el = document.createElement("div")
    el.className = "toast"
    el.setAttribute("role", "status")
    document.body.append(el)
  }
  el.textContent = tekst
  el.classList.toggle("fout", isFout)
  el.classList.remove("verborgen")
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.add("verborgen"), isFout ? 6000 : 3000)
}

// ---------- Dialoog ----------
const dlg = $("#dialoog")
let dlgHandler = null
function dialoog({ titel, inhoud, knop = "Bevestigen", klasse = "knop", bij, breed = false }) {
  dlg.style.width = breed ? "min(900px, calc(100vw - 24px))" : ""
  $("#dialoogtitel").textContent = titel
  $("#dialooginhoud").innerHTML = inhoud
  $("#dialoogvoet").innerHTML = `
    <button class="knop stil" value="annuleer" formnovalidate>Annuleren</button>
    ${bij ? `<button class="${klasse}" value="ok">${esc(knop)}</button>` : ""}`
  dlgHandler = bij
  dlg.showModal()
  const eerste = $("#dialooginhoud input:not([type=hidden]), #dialooginhoud select")
  if (eerste) eerste.focus()
}
$("#dialoogform").addEventListener("submit", async (e) => {
  const knop = e.submitter
  if (!knop || knop.value !== "ok" || !dlgHandler) return
  e.preventDefault()
  const fd = Object.fromEntries(new FormData(e.target))
  knop.disabled = true
  try {
    const ok = await dlgHandler(fd, e.target)
    if (ok !== false) dlg.close()
  } catch (err) {
    toast(err.message, true)
  } finally {
    knop.disabled = false
  }
})

// ---------- Aanmelden ----------
let ik = null
const isSuper = () => ik?.rol === "superadmin"
$("#afmelden").addEventListener("click", async () => {
  await api("/api/afmelden", { methode: "POST" }).catch(() => {})
  location.href = "/aanmelden/"
})

// ---------- Tabs ----------
const inhoud = $("#inhoud")
let huidigeTab = null
function kiesTab(naam) {
  if (!tabs[naam]) naam = "overzicht"
  huidigeTab = naam
  $$(".tab").forEach((t) => t.setAttribute("aria-selected", t.dataset.tab === naam ? "true" : "false"))
  if (location.hash.slice(1) !== naam) history.replaceState(null, "", `#${naam}`)
  herlaad()
}
$$(".tab").forEach((t) => t.addEventListener("click", () => kiesTab(t.dataset.tab)))
async function herlaad() {
  inhoud.innerHTML = `<p class="zacht">Laden…</p>`
  try {
    await tabs[huidigeTab]()
  } catch (err) {
    if (err.message !== "Niet aangemeld") inhoud.innerHTML = `<div class="melding fout">${esc(err.message)}</div>`
  }
  vernieuwTeller()
}
async function vernieuwTeller() {
  try {
    const { cijfers } = await api("/api/beheer/overzicht")
    $("#teller-aanvragen").textContent = cijfers.nieuwe_aanvragen ? cijfers.nieuwe_aanvragen : ""
  } catch {}
}

// Klikacties via data-actie
inhoud.addEventListener("click", (e) => {
  const el = e.target.closest("[data-actie]")
  if (!el) return
  const f = acties[el.dataset.actie]
  if (f) f(el.dataset, el)
})

let productenCache = null
async function producten() {
  if (!productenCache) productenCache = (await api("/api/beheer/producten")).producten
  return productenCache
}

// =============== OVERZICHT ===============
const tabs = {}
// Knoppen met data-actie; vooraan gedeclareerd, want sommige tabs (Demo) voegen er al vroeger in het bestand acties aan toe
const acties = {}
tabs.overzicht = async () => {
  const { cijfers: c, aflopend } = await api("/api/beheer/overzicht")
  inhoud.innerHTML = `
    <p class="label" style="margin:4px 0 8px">${esc(datum(vandaag()))}</p>
    <h1>Overzicht</h1>
    <p>${c.nieuwe_aanvragen
      ? `<strong>${c.nieuwe_aanvragen} nieuwe aanvra${c.nieuwe_aanvragen === 1 ? "ag wacht" : "gen wachten"}</strong> op facturatie.`
      : "<strong>Geen nieuwe aanvragen.</strong>"}
      ${aflopend.length ? ` ${aflopend.length} toegangsrecht${aflopend.length === 1 ? "" : "en"} loopt binnen 14 dagen af.` : " Geen toegangsrechten die binnenkort aflopen."}</p>
    <div class="cijfers" style="margin-top:16px">
      <div class="cijfer ${c.nieuwe_aanvragen ? "koper" : ""}"><div class="label">Nieuwe aanvragen</div><div class="waarde">${c.nieuwe_aanvragen}</div></div>
      <div class="cijfer"><div class="label">Wacht op activatie</div><div class="waarde">${c.gefactureerd}</div></div>
      <div class="cijfer"><div class="label">Actieve rechten</div><div class="waarde">${c.actieve_rechten}</div></div>
      <div class="cijfer"><div class="label">Cursisten</div><div class="waarde">${c.cursisten}</div></div>
      <div class="cijfer"><div class="label">Ondernemingen</div><div class="waarde">${c.centrales}</div></div>
    </div>
    <h2>01 Loopt binnen 14 dagen af</h2>
    ${aflopend.length
      ? `<div class="lijst">${aflopend.map((r) => `
        <div class="rij">
          <div>
            <div class="titel">${esc(r.klant || r.email)}</div>
            <div class="meta"><span>${esc(r.product_naam)}</span><span>einde <span class="mono">${datum(r.eind_datum)}</span></span>
              <span class="status ${r.dagen_resterend < 0 ? "s-afwijking" : "s-aandacht"}">${r.dagen_resterend < 0 ? "verlopen" : `nog <span class="mono">${r.dagen_resterend}</span> d`}</span>
              <span>modules niet af <span class="mono">${r.modules_niet_af}</span></span>
              ${r.verlengingen_max ? `<span>verlengd <span class="mono">${r.verlengingen}/${r.verlengingen_max}</span></span>` : ""}
              ${r.verlenging_aangevraagd ? `<span class="status s-concept">verlenging aangevraagd</span>` : ""}</div>
          </div>
          <div class="knoppen">${!r.verlenging_aangevraagd && r.verlengingen < r.verlengingen_max && r.aanvragen_tot >= vandaag()
            ? `<button class="knop licht klein" data-actie="verlengAanvraag" data-id="${r.id}" data-prijs="${r.verlenging_prijs ?? ""}" data-nr="${r.verlengingen + 1}" data-max="${r.verlengingen_max}" data-tot="${r.aanvragen_tot}">Verlenging registreren</button>`
            : ""}</div>
        </div>`).join("")}</div>`
      : `<div class="leeg">Niets af te handelen.</div>`}
    <h2>02 Werkwijze</h2>
    <ol class="klein">
      <li>Nieuwe aanvraag binnen via het inschrijfformulier.</li>
      <li>Je maakt de factuur in je eigen boekhoudtool en noteert het factuurnummer.</li>
      <li>Na betaling (of meteen, zoals je verkiest) klik je op <em>Activeren</em>: de toegang start.</li>
      <li>Maandabonnement: na elke betaling klik je op <em>Verlengen</em> (+1 maand).</li>
      <li>Toegang tot het platform (ABO-PLATFORM): per jaar; verleng na betaling met <em>Verlengen</em> (+12 maanden). Een cursus loopt mee met die toegang en heeft geen eigen einddatum. Oude rechten (van vóór 23 november 2026) houden hun eigen periode en verlenging.</li>
    </ol>
    <p class="klein zacht">Aanvraagformulier voor klanten: <a href="/aanvragen/" target="_blank" rel="noopener">/aanvragen/</a></p>`
}

// =============== AANVRAGEN ===============
let aanvraagFilter = ""
tabs.aanvragen = async () => {
  const { aanvragen } = await api(`/api/beheer/aanvragen${aanvraagFilter ? `?status=${aanvraagFilter}` : ""}`)
  inhoud.innerHTML = `
    <h1>Aanvragen</h1>
    <div class="balk">
      <select id="aanvraagfilter" style="max-width:260px" aria-label="Filter">
        <option value="">Open (nieuw en gefactureerd)</option>
        <option value="nieuw">Nieuw</option>
        <option value="gefactureerd">Gefactureerd</option>
        <option value="geactiveerd">Geactiveerd</option>
        <option value="geweigerd">Geweigerd</option>
      </select>
    </div>
    ${aanvragen.length ? `<div class="lijst">${aanvragen.map(aanvraagRij).join("")}</div>` : `<div class="leeg">Geen aanvragen in deze lijst.</div>`}`
  const sel = $("#aanvraagfilter")
  sel.value = aanvraagFilter
  sel.addEventListener("change", () => {
    aanvraagFilter = sel.value
    herlaad()
  })
  window._aanvragen = Object.fromEntries(aanvragen.map((a) => [a.id, a]))
}
// Een onderneming heet in de databank 'centrale'. Een verlenging hoort bij een onderneming als ze een organisatie heeft.
const isOnderneming = (a) => a.type === "centrale" || (a.type === "verlenging" && !!a.organisatie_id)
function aanvraagRij(a) {
  const naam = [a.voornaam, a.achternaam].filter(Boolean).join(" ")
  const open = a.status === "nieuw" || a.status === "gefactureerd"
  const org = isOnderneming(a)
  return `
  <div class="rij">
    <div>
      <div class="titel">${org ? esc(a.organisatie_naam || naam) : esc(naam || a.email)} <span class="tag">${a.demo ? (a.type === "verlenging" ? "demotoegang hernieuwen" : "gratis demotoegang") : a.type === "verlenging" ? "verlenging" : org ? "onderneming" : "persoon"}</span></div>
      <div class="meta">
        ${org ? `<span>${esc(naam)}</span>` : ""}
        ${a.demo && a.organisatie_naam ? `<span>${esc(a.organisatie_naam)}</span>` : ""}
        ${!org && !a.demo && a.organisatie_naam ? `<span>factuur op <strong>${esc(a.organisatie_naam)}</strong>${a.btw_nummer ? ` · <span class="mono">${esc(a.btw_nummer)}</span>` : ""}</span>` : ""}
        <span>${esc(a.email)}</span>
        <span>${esc(a.product)}${a.aantal_plaatsen > 1 ? ` · <span class="mono">${a.aantal_plaatsen}</span> plaatsen` : ""}</span>
        ${a.demo ? `<span>gratis · ${a.demo_dagen} dagen${a.recht_eind ? ` · nu tot <span class="mono">${datum(a.recht_eind)}</span>` : ""}</span>` : a.bedrag_excl_btw !== null ? `<span class="mono">${euro(a.bedrag_excl_btw)} excl. btw</span>` : `<span class="status s-aandacht">geen prijs</span>`}
        <span class="mono">${tijdstip(a.ingediend_op)}</span>
        ${a.factuurnummer ? `<span>factuur <span class="mono">${esc(a.factuurnummer)}</span></span>` : ""}
        ${aanvraagStatus(a.status)}
      </div>
    </div>
    <div class="knoppen">
      <button class="knop stil klein" data-actie="aanvraagDetail" data-id="${a.id}">Details</button>
      ${a.status === "nieuw" && !a.demo ? `<button class="knop licht klein" data-actie="factureer" data-id="${a.id}">Factuur noteren</button>` : ""}
      ${open ? `<button class="knop klein" data-actie="activeer" data-id="${a.id}">Activeren</button>` : ""}
      ${open ? `<button class="knop gevaar klein" data-actie="weiger" data-id="${a.id}">Weigeren</button>` : ""}
    </div>
  </div>`
}

// =============== TOEGANGSRECHTEN ===============
let rechtFilter = "actief"
let rechtZoek = ""
tabs.rechten = async () => {
  const q = new URLSearchParams({ filter: rechtFilter })
  if (rechtZoek) q.set("zoek", rechtZoek)
  const { rechten } = await api(`/api/beheer/rechten?${q}`)
  window._rechten = Object.fromEntries(rechten.map((r) => [r.id, r]))
  inhoud.innerHTML = `
    <h1>Toegangsrechten</h1>
    <div class="balk">
      <select id="rechtfilter" style="max-width:200px" aria-label="Filter">
        <option value="actief">Actief</option>
        <option value="aflopend">Loopt af (14 d)</option>
        <option value="verlopen">Verlopen of gestopt</option>
        <option value="alle">Alle</option>
      </select>
      <input id="rechtzoek" class="groei" type="search" placeholder="Zoek op klant, e-mail of factuurnummer" value="${esc(rechtZoek)}">
      <button class="knop" data-actie="nieuwRecht">Nieuw toegangsrecht</button>
    </div>
    ${rechten.length ? `<div class="lijst">${rechten.map(rechtRij).join("")}</div>` : `<div class="leeg">Geen toegangsrechten in deze lijst.</div>`}`
  const sel = $("#rechtfilter")
  sel.value = rechtFilter
  sel.addEventListener("change", () => { rechtFilter = sel.value; herlaad() })
  let t
  $("#rechtzoek").addEventListener("input", (e) => {
    clearTimeout(t)
    t = setTimeout(() => { rechtZoek = e.target.value.trim(); herlaad().then(() => { const z = $("#rechtzoek"); z.focus(); z.setSelectionRange(z.value.length, z.value.length) }) }, 350)
  })
}
function rechtRij(r) {
  const centrale = r.klanttype === "centrale"
  return `
  <div class="rij">
    <div>
      <div class="titel">${esc(r.klant || r.email)} <span class="tag">${centrale ? "onderneming" : "persoon"}</span></div>
      <div class="meta">
        <span>${esc(r.product)}</span>
        <span><span class="mono">${datum(r.start_datum)}</span> – <span class="mono">${r.eind_datum ? datum(r.eind_datum) : "onbeperkt"}</span></span>
        ${centrale ? `<span>plaatsen <span class="mono">${r.plaatsen_gebruikt}/${r.aantal_plaatsen}</span></span>` : ""}
        ${r.product_type !== "abonnement" ? `${r.verlengingen_max ? `<span>verlengd <span class="mono">${r.verlengingen}/${r.verlengingen_max}</span></span>` : ""}` : ""}
        ${r.factuurnummer ? `<span>factuur <span class="mono">${esc(r.factuurnummer)}</span></span>` : ""}
        ${rechtStatus(r)}
      </div>
    </div>
    <div class="knoppen">
      ${r.status !== "ingetrokken" ? `<button class="knop klein" data-actie="verleng" data-id="${r.id}" data-titel="${esc(r.klant || r.email)}">Verlengen</button>` : ""}
      ${centrale ? `<button class="knop licht klein" data-actie="openCentrale" data-id="${r.organisatie_id}">Plaatsen</button>` : ""}
      <button class="knop stil klein" data-actie="rechtMeer" data-id="${r.id}">Meer</button>
    </div>
  </div>`
}

// =============== ONDERNEMINGEN (in de databank: organisaties, aanvraagtype centrale) ===============
let centraleOpen = null
tabs.centrales = async () => {
  if (centraleOpen) return centraleDetail(centraleOpen)
  const { centrales } = await api("/api/beheer/centrales")
  inhoud.innerHTML = `
    <h1>Ondernemingen</h1>
    <p class="zacht klein">Een onderneming ontstaat bij de activatie van een aanvraag van een onderneming of via Nieuw toegangsrecht. De contactpersoon wordt beheerder en maakt zelf logins aan voor de medewerkers.</p>
    ${centrales.length ? `<div class="lijst">${centrales.map((o) => `
      <div class="rij">
        <div>
          <div class="titel">${esc(o.naam)}</div>
          <div class="meta">
            ${o.btw_nummer ? `<span class="mono">${esc(o.btw_nummer)}</span>` : ""}
            <span>${esc(o.contact_naam || "")} ${o.contact_email ? `· ${esc(o.contact_email)}` : ""}</span>
            <span>personen <span class="mono">${o.personen}</span></span>
            <span>plaatsen <span class="mono">${o.plaatsen_gebruikt}/${o.plaatsen}</span></span>
            <span>actieve rechten <span class="mono">${o.actieve_rechten}</span></span>
          </div>
        </div>
        <div class="knoppen"><button class="knop klein" data-actie="openCentrale" data-id="${o.id}">Openen</button></div>
      </div>`).join("")}</div>` : `<div class="leeg">Nog geen ondernemingen.</div>`}`
}
async function centraleDetail(oid) {
  const { centrale: o, personen, rechten, locaties } = await api(`/api/beheer/centrales/${oid}`)
  window._centrale = { o, personen, rechten, locaties }
  const geldige = rechten.filter((r) => r.geldig)
  inhoud.innerHTML = `
    <p><a href="#centrales" data-actie="terugCentrales">← Alle ondernemingen</a></p>
    <h1>${esc(o.naam)}</h1>
    <div class="meta klein zacht" style="display:flex;gap:6px 14px;flex-wrap:wrap;margin-top:6px">
      ${o.btw_nummer ? `<span class="mono">${esc(o.btw_nummer)}</span>` : ""}
      ${o.contact_naam ? `<span>${esc(o.contact_naam)}</span>` : ""}
      ${o.contact_email ? `<span>${esc(o.contact_email)}</span>` : ""}
      ${o.telefoon ? `<span class="mono">${esc(o.telefoon)}</span>` : ""}
    </div>
    <div class="knoppen" style="margin-top:12px">
      <button class="knop licht klein" data-actie="wijzigCentrale">Gegevens wijzigen</button>
      <button class="knop klein" data-actie="persoonToevoegen">Persoon toevoegen</button>
      <button class="knop licht klein" data-actie="locatieToevoegen">Locatie toevoegen</button>
    </div>
    ${!personen.some((p) => p.rol === "centrale_verantwoordelijke") ? `<div class="melding">Deze onderneming heeft nog geen beheerder. Maak een persoon beheerder, zodat de onderneming zelf logins voor medewerkers kan aanmaken.</div>` : ""}

    <h2>01 Toegangsrechten en plaatsen</h2>
    ${rechten.length ? `<div class="lijst">${rechten.map((r) => `
      <div class="rij">
        <div>
          <div class="titel">${esc(r.product)}</div>
          <div class="meta">
            <span><span class="mono">${datum(r.start_datum)}</span> – <span class="mono">${r.eind_datum ? datum(r.eind_datum) : "onbeperkt"}</span></span>
            <span>plaatsen <span class="mono">${r.gebruikt}/${r.aantal_plaatsen}</span></span>
            ${r.factuurnummer ? `<span>factuur <span class="mono">${esc(r.factuurnummer)}</span></span>` : ""}
            ${rechtStatus({ ...r, dagen_resterend: r.eind_datum ? Math.round((new Date(r.eind_datum) - new Date(vandaag())) / 864e5) : null })}
          </div>
        </div>
        <div class="knoppen">
          <button class="knop klein" data-actie="verleng" data-id="${r.id}" data-titel="${esc(o.naam)}">Verlengen</button>
          <button class="knop licht klein" data-actie="plaatsenWijzigen" data-id="${r.id}" data-aantal="${r.aantal_plaatsen}" data-gebruikt="${r.gebruikt}">Aantal plaatsen</button>
        </div>
      </div>`).join("")}</div>` : `<div class="leeg">Geen toegangsrechten.</div>`}

    ${locaties.length ? `<h2>02 Locaties</h2><div class="lijst">${locaties.map((l) => {
      const n = personen.filter((p) => p.organisatie_id === l.id)
      const bh = n.filter((p) => p.rol === "centrale_verantwoordelijke")
      return `<div class="rij"><div><div class="titel">${esc(l.naam)}</div><div class="meta">${l.adres ? `<span>${esc(l.adres)}</span>` : ""}
        <span>personen <span class="mono">${n.length}</span></span><span>beheerder: ${bh.length ? bh.map((b) => esc([b.voornaam, b.achternaam].filter(Boolean).join(" ") || b.email)).join(", ") : `<span class="status s-aandacht">nog geen</span>`}</span></div></div></div>`
    }).join("")}</div>` : ""}

    <h2>${locaties.length ? "03" : "02"} Personen</h2>
    ${personen.length ? `<div class="lijst">${personen.map((p) => `
      <div class="rij">
        <div>
          <div class="titel">${esc([p.voornaam, p.achternaam].filter(Boolean).join(" ") || p.email)}
            ${p.rol === "centrale_verantwoordelijke" ? `<span class="tag">beheerder</span>` : ""}
            ${!p.actief ? `<span class="status s-indicatief">inactief</span>` : !p.account_actief ? `<span class="status s-aandacht">nog niet aangemeld</span>` : ""}</div>
          <div class="meta"><span>${esc(p.email)}</span>${locaties.length ? `<span>${esc(p.locatie)}</span>` : ""}
            ${p.plaatsen.length ? p.plaatsen.map((pl) => `<span>${esc(pl.product)} <button class="knop stil klein" style="min-height:26px;padding:0 6px" data-actie="plaatsIntrekken" data-id="${pl.toewijzing}" title="Plaats intrekken">×</button></span>`).join("") : `<span class="zacht">geen plaats</span>`}
          </div>
        </div>
        <div class="knoppen">
          ${geldige.length ? `<button class="knop licht klein" data-actie="plaatsToewijzen" data-id="${p.id}" data-naam="${esc(p.voornaam || p.email)}">Plaats toewijzen</button>` : ""}
          ${p.actief ? `<button class="knop stil klein" data-actie="uitnodiging" data-id="${p.id}" data-naam="${esc(p.voornaam || p.email)}">${p.account_actief ? "Aanmeldlink" : "Uitnodiging"}</button>` : ""}
          <button class="knop stil klein" data-actie="wisselRol" data-id="${p.id}" data-rol="${p.rol === "centrale_verantwoordelijke" ? "cursist" : "centrale_verantwoordelijke"}">${p.rol === "centrale_verantwoordelijke" ? "Geen beheerder" : "Maak beheerder"}</button>
        </div>
      </div>`).join("")}</div>` : `<div class="leeg">Nog geen personen.</div>`}`
}

// =============== CURSISTEN ===============
let cursistZoek = ""
tabs.cursisten = async () => {
  const { cursisten } = await api(`/api/beheer/cursisten${cursistZoek ? `?zoek=${encodeURIComponent(cursistZoek)}` : ""}`)
  inhoud.innerHTML = `
    <h1>Cursisten</h1>
    <div class="balk"><input id="cursistzoek" class="groei" type="search" placeholder="Zoek op naam, e-mail of onderneming" value="${esc(cursistZoek)}"></div>
    ${cursisten.length ? `<div class="lijst">${cursisten.map((g) => `
      <div class="rij">
        <div>
          <div class="titel">${esc([g.voornaam, g.achternaam].filter(Boolean).join(" ") || g.email)}
            ${g.centrale ? `<span class="tag">${esc(g.centrale)}</span>` : `<span class="tag">persoon</span>`}
            ${!g.actief ? `<span class="status s-indicatief">inactief</span>` : ""}</div>
          <div class="meta">
            <span>${esc(g.email)}</span>
            <span>modules <span class="mono">${g.modules_toegang}</span></span>
            <span>lessen af <span class="mono">${g.lessen_af}</span></span>
            <span>attesten <span class="mono">${g.attesten}</span></span>
            <span>punten <span class="mono">${g.punten}</span></span>
            <span>sinds <span class="mono">${datum(g.aangemaakt_op)}</span></span>
          </div>
        </div>
        <div class="knoppen"><button class="knop stil klein" data-actie="cursistNaam" data-id="${g.id}" data-voornaam="${esc(g.voornaam || "")}" data-achternaam="${esc(g.achternaam || "")}">Naam corrigeren</button><button class="knop stil klein" data-actie="cursistActief" data-id="${g.id}" data-actief="${g.actief ? "0" : "1"}">${g.actief ? "Deactiveren" : "Activeren"}</button></div>
      </div>`).join("")}</div>` : `<div class="leeg">Geen cursisten gevonden.</div>`}`
  let t
  $("#cursistzoek").addEventListener("input", (e) => {
    clearTimeout(t)
    t = setTimeout(() => { cursistZoek = e.target.value.trim(); herlaad().then(() => { const z = $("#cursistzoek"); z.focus(); z.setSelectionRange(z.value.length, z.value.length) }) }, 350)
  })
}

// =============== LEERLIJN ===============
let leerFilter = { organisatie: "", zoek: "" }
let leerData = []
tabs.leerlijn = async () => {
  const q = new URLSearchParams(Object.entries(leerFilter).filter(([, v]) => v))
  const d = await api(`/api/beheer/leerlijn${q.toString() ? "?" + q : ""}`)
  leerData = d.deelnemers
  const actief = d.deelnemers.filter((m) => m.cursussen.some((c) => c.toegang || c.deels || c.af))
  const geldig = d.deelnemers.flatMap((m) => m.attesten.filter((a) => !a.ingetrokken_op))
  const gestart = d.deelnemers.filter((m) => m.totaal.lessen_af > 0).length
  inhoud.innerHTML = `
    <h1>Leerlijn</h1>
    <p class="zacht klein">Voortgang van alle deelnemers per cursus, uit de cursusapps. Klik op een deelnemer voor modules, toetsscores, badges en attesten (intrekken of handmatig uitreiken).</p>
    <div class="cijfers" style="margin:12px 0">
      <div class="cijfer"><div class="label">Deelnemers</div><div class="waarde">${d.deelnemers.length}</div></div>
      <div class="cijfer"><div class="label">Met opleiding</div><div class="waarde">${actief.length}</div></div>
      <div class="cijfer"><div class="label">Gestart</div><div class="waarde">${gestart}</div></div>
      <div class="cijfer"><div class="label">Cursussen af</div><div class="waarde">${d.deelnemers.reduce((t, m) => t + m.totaal.cursussen_af, 0)}</div></div>
      <div class="cijfer ${geldig.length ? "koper" : ""}"><div class="label">Attesten</div><div class="waarde">${geldig.length}</div></div>
    </div>
    <div class="balk">
      <select id="leerorg" style="max-width:300px" aria-label="Bedrijf"><option value="">Alle bedrijven en personen</option>
        ${d.bedrijven.map((b) => `<option value="${b.id}" ${b.id === leerFilter.organisatie ? "selected" : ""}>${esc(b.naam)}</option>`).join("")}</select>
      <input id="leerzoek" class="groei" type="search" placeholder="Zoek op naam, e-mail of bedrijf" value="${esc(leerFilter.zoek)}">
    </div>
    ${d.meer ? `<div class="melding">Meer dan 400 deelnemers: kies een bedrijf of zoek om de lijst te verkleinen.</div>` : ""}
    ${actief.length ? matrix(actief, { bedrijf: true }) : `<div class="leeg">Nog geen deelnemers met een opleiding.</div>`}`
  $("#leerorg").addEventListener("change", (e) => { leerFilter.organisatie = e.target.value; herlaad() })
  let t
  $("#leerzoek").addEventListener("input", (e) => {
    clearTimeout(t)
    t = setTimeout(() => { leerFilter.zoek = e.target.value.trim(); herlaad().then(() => { const z = $("#leerzoek"); z.focus(); z.setSelectionRange(z.value.length, z.value.length) }) }, 350)
  })
}
function toonDeelnemer(id) {
  const m = leerData.find((x) => x.id === id)
  if (!m) return
  const zonder = m.cursussen.filter((c) => !c.attest && (c.toegang || c.deels || c.af))
  dialoog({
    titel: m.naam,
    breed: true,
    inhoud: deelnemerDetail(m, { beheer: true, reset: true }) + (zonder.length ? `
      <h3 style="margin:16px 0 6px">Attest handmatig uitreiken</h3>
      <p class="klein zacht">Bijvoorbeeld na een examen buiten de academy, of opnieuw na intrekken. Het attest vermeldt de voortgang zoals ze nu is.</p>
      <div class="balk"><select id="uitreikcursus" style="max-width:340px">${zonder.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} · ${esc(c.titel)} (${c.pct === null ? c.af + " lessen" : c.pct + " %"})</option>`).join("")}</select>
      <button class="knop licht" type="button" id="uitreiken" data-gebruiker="${m.id}">Uitreiken</button></div>` : ""),
  })
}
inhoud.addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-deelnemer]")
  if (tr && !e.target.closest("a")) toonDeelnemer(tr.dataset.deelnemer)
})
inhoud.addEventListener("keydown", (e) => {
  const tr = e.target.closest("tr[data-deelnemer]")
  if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toonDeelnemer(tr.dataset.deelnemer) }
})
$("#dialooginhoud").addEventListener("click", async (e) => {
  const intrek = e.target.closest("[data-intrek]")
  if (intrek) {
    const reden = prompt(`Attest ${intrek.dataset.nummer} intrekken. Reden (verplicht):`)
    if (!reden || !reden.trim()) return
    try {
      await api(`/api/beheer/attesten/${intrek.dataset.intrek}/intrek`, { methode: "POST", data: { reden } })
      toast("Attest ingetrokken")
      dlg.close()
      herlaad()
    } catch (err) { toast(err.message, true) }
    return
  }
  const rs = e.target.closest("#resetknop")
  if (rs) {
    const cursus = $("#resetcursus").value
    if (!confirm(`Voortgang van ${cursus} wissen voor ${rs.dataset.naam}? Lessen, opdrachten en toetsresultaten van deze cursus verdwijnen. Attesten en badges blijven. Dit kan niet ongedaan gemaakt worden.`)) return
    rs.disabled = true
    try {
      const r = await api(`/api/beheer/cursisten/${rs.dataset.gebruiker}/reset`, { methode: "POST", data: { cursus } })
      toast(`Voortgang gereset: ${r.cursussen.join(" en ")}`)
      dlg.close()
      herlaad()
    } catch (err) { toast(err.message, true); rs.disabled = false }
    return
  }
  const uit = e.target.closest("#uitreiken")
  if (uit) {
    uit.disabled = true
    try {
      const r = await api("/api/beheer/attesten", { methode: "POST", data: { gebruiker_id: uit.dataset.gebruiker, cursus: $("#uitreikcursus").value } })
      toast(`Attest ${r.attest.nummer} uitgereikt`)
      dlg.close()
      herlaad()
    } catch (err) { toast(err.message, true); uit.disabled = false }
  }
})

// =============== CURSUSSEN ===============
// Startpagina (cursussen.startpagina): enkel "inschrijven mogelijk" staat online; de twee andere standen zijn offline (tester).
const STARTPAGINA = [
  ["niet_tonen", "Niet tonen", "offline · niet op de startpagina, geen demo"],
  ["voorbereiding", "In voorbereiding", "offline · op de startpagina met de demo, zonder inschrijven"],
  ["inschrijven", "Inschrijven mogelijk", "online · met prijs en inschrijfknop"],
]
tabs.cursussen = async () => {
  const { cursussen } = await api("/api/beheer/cursussen")
  const struct = (c) => {
    const s = c.structuur
    if (!s) return `<span class="status s-aandacht">nog niet gemeld</span><div class="klein zacht">open de cursus één keer</div>`
    return `${s.bevestigd ? `<span class="status s-conform">bevestigd</span>` : `<span class="status s-aandacht">voorlopig</span>`}
      <div class="klein"><span class="mono">${s.modules}</span> modules · <span class="mono">${s.lessen}</span> lessen · <span class="mono">${s.toetsen}</span> toetsen</div>
      ${s.verouderd ? `<div class="klein" style="color:var(--aandacht)">cursus gewijzigd: open ze opnieuw</div>` : `<div class="klein zacht">${esc(tijdstip(s.bijgewerkt_op))}</div>`}`
  }
  // Talen: NL is de standaard; FR toont of er een Franse demo en een volledige Franse cursus is (met link naar de Franse demo)
  const talen = (c) => {
    const t = c.talen || {}
    const nl = t.nl ? `<span class="tag">NL</span>` : `<span class="zacht klein">geen app</span>`
    if (!t.fr_demo && !t.fr_cursus) return `${nl}<div class="klein zacht">geen Franse versie</div>`
    const voor = c.afgeleid?.length ? ` <span class="klein zacht">voor ${t.fr_codes.map(esc).join(", ")}</span>` : ""
    const wat = [t.fr_demo ? "demo" : "", t.fr_cursus ? "volledige cursus" : "cursus nog niet vertaald"].filter(Boolean).join(" · ")
    const link = t.fr_demo && !c.afgeleid?.length ? ` <a class="klein" href="/fr/demo/${encodeURIComponent(c.code)}/" target="_blank" rel="noopener">openen</a>` : ""
    return `${nl} <span class="tag">FR</span>${voor}<div class="klein zacht">FR: ${wat}${link}</div>`
  }
  const prijs = (c) => (c.producten || []).filter((p) => /^(CRS|PAK)-/.test(p.code)).map((p) => `${esc(p.code)} <span class="mono">${p.prijs === null ? "prijs volgt" : esc(euro(p.prijs))}</span>${p.actief ? "" : " (inactief)"}`).join("<br>") || `<span class="zacht">geen</span>`
  inhoud.innerHTML = `
    <h1>Cursussen</h1>
    <p class="zacht klein">Startpagina: <strong>niet tonen</strong> (niet op de startpagina en de prijzenpagina, geen publieke demo),
      <strong>in voorbereiding</strong> (op de startpagina met de demo, zonder prijs en zonder inschrijven) of
      <strong>inschrijven mogelijk</strong> (met prijs en inschrijfknop). Enkel bij <em>inschrijven mogelijk</em> staat de cursus online en kunnen
      cursisten met toegang ze openen; anders enkel beheerders (als tester). De <em>lessenlijst</em> komt uit de cursusapp zelf:
      open de cursus als beheerder om ze te bevestigen (nodig voor voortgang in procent en voor attesten). Doe dat opnieuw na elke nieuwe versie van de app.</p>
    <div class="scroll-x paneel" style="padding:0"><table class="eenvoudig">
      <thead><tr><th>Cursus</th><th>Startpagina</th><th>Lessenlijst</th><th>Talen</th><th class="num">Modules klaar</th><th>Product</th><th class="num">Met toegang</th><th class="num">Gestart</th><th class="num">Attesten</th><th></th></tr></thead>
      <tbody>${cursussen.map((c) => `<tr>
        <td><span class="tag">${esc(c.code)}</span><div><strong>${esc(c.titel)}</strong></div>
          <div class="klein zacht">${c.bron ? `app, basis en voortgang van <span class="mono">${esc(c.bron)}</span> · ${esc((c.app_modules || []).join(", "))}`
            : c.afgeleid?.length ? `bron van ${c.afgeleid.map(esc).join(" en ")}: hier onderhoud je de inhoud (één app, één keer de basis) · ${esc(c.bestanden || "geen app")}`
            : esc(c.bestanden || "geen app")}</div></td>
        <td>${c.afgeleid?.length ? `<span class="status s-indicatief">bron</span><div class="klein zacht">niet zelf op de startpagina; enkel beheerders openen ze</div>` : `<select data-startpagina="${c.id}" data-was="${esc(c.startpagina)}" data-toegang="${c.met_toegang ?? 0}" aria-label="Startpagina voor ${esc(c.code)}" style="min-width:190px">
            ${STARTPAGINA.map(([w, t]) => `<option value="${w}"${w === c.startpagina ? " selected" : ""}>${t}</option>`).join("")}</select>
          <div class="klein zacht">${esc(STARTPAGINA.find(([w]) => w === c.startpagina)?.[2] || "")}</div>`}</td>
        <td>${struct(c)}</td>
        <td>${talen(c)}</td>
        <td class="num mono">${c.modules_klaar ?? 0}/${c.modules ?? 0}</td>
        <td class="klein">${prijs(c)}</td>
        <td class="num mono">${c.met_toegang ?? 0}</td>
        <td class="num mono">${c.gestart ?? 0}</td>
        <td class="num mono">${c.attesten ?? 0}</td>
        <td><div class="knoppen">
          ${c.app ? `<a class="knop klein" style="text-decoration:none;display:inline-flex;align-items:center" href="/cursus/${encodeURIComponent(c.code)}/" target="_blank" rel="noopener">Openen</a>` : ""}
          ${c.demo ? `<a class="knop licht klein" style="text-decoration:none;display:inline-flex;align-items:center" href="/demo/${encodeURIComponent(c.code)}/" target="_blank" rel="noopener">Demo</a>` : ""}
          ${c.afgeleid?.length ? "" : `<a class="knop stil klein" style="text-decoration:none;display:inline-flex;align-items:center" href="/attest/voorbeeld/${encodeURIComponent(c.code)}" target="_blank" rel="noopener">Voorbeeldattest</a>`}
        </div></td>
      </tr>`).join("")}</tbody></table></div>
    <p class="klein zacht" style="margin-top:12px">Prijzen stel je in via Instellingen. Een cursus zonder prijs toont op de startpagina "prijs volgt"; inschrijven kan, de prijs leg je vast bij de facturatie.</p>`
  inhoud.querySelectorAll("[data-startpagina]").forEach((el) =>
    el.addEventListener("change", async () => {
      const keuze = el.value
      const n = Number(el.dataset.toegang) || 0
      if (el.dataset.was === "inschrijven" && keuze !== "inschrijven" && n > 0 &&
          !confirm(`${n} ${n === 1 ? "persoon heeft" : "personen hebben"} toegang tot deze cursus. Offline kunnen ze de cursus niet meer openen (de voortgang blijft bewaard). Doorgaan?`)) {
        el.value = el.dataset.was
        return
      }
      el.disabled = true
      try {
        await api(`/api/beheer/cursussen/${el.dataset.startpagina}/startpagina`, { methode: "POST", data: { startpagina: keuze } })
        toast(`Startpagina: ${STARTPAGINA.find(([w]) => w === keuze)[1].toLowerCase()}`)
        herlaad()
      } catch (err) {
        el.value = el.dataset.was
        el.disabled = false
        toast(err.message, true)
      }
    }),
  )
}

// =============== VERSIES ===============
const soortTekst = {
  nieuw: ["s-concept", "nieuw"],
  inhoudelijk: ["s-afwijking", "inhoudelijk gewijzigd"],
  redactioneel: ["s-conform", "redactioneel gewijzigd"],
  te_beoordelen: ["s-aandacht", "te beoordelen"],
  weggevallen: ["s-indicatief", "weggevallen"],
  verplaatst: ["s-indicatief", "verplaatst"],
}
const versieStatus = {
  concept: `<span class="status s-concept">concept</span>`,
  proef: `<span class="status s-aandacht">proef</span>`,
  actueel: `<span class="status s-conform">actueel</span>`,
  archief: `<span class="status s-indicatief">archief</span>`,
}
let versieOpen = null
tabs.versies = async () => {
  if (versieOpen) return versieDetail(versieOpen)
  const { modules } = await api("/api/beheer/versies")
  window._modules = Object.fromEntries(modules.map((m) => [m.module_id, m]))
  let cursus = null
  inhoud.innerHTML = `
    <h1>Versies</h1>
    <p class="zacht klein">Elke module heeft een eigen versie. Een cursist blijft op zijn versie tot een nieuwe versie actueel wordt; wie dan toegang heeft, gaat mee. Afgeronde lessen die niet inhoudelijk wijzigden, blijven afgerond.</p>
    ${modules.map((m) => {
      const kop = m.cursus !== cursus ? `${cursus !== null ? "</div>" : ""}<h2>${esc(m.cursus)}</h2><div class="lijst">` : ""
      cursus = m.cursus
      const open = m.versies.find((v) => v.status === "concept" || v.status === "proef")
      const act = m.versies.find((v) => v.status === "actueel")
      return `${kop}<div class="rij"><div>
        <div class="titel"><span class="mono">${esc(m.code)}</span> ${esc(m.titel)}</div>
        <div class="meta">
          ${m.versies.map((v) => `<span><span class="mono">${esc(v.label)}</span> ${versieStatus[v.status]} · <span class="mono">${v.lessen}</span> lessen · <span class="mono">${v.volgers}</span> cursisten${v.te_beoordelen ? ` · <span class="status s-aandacht"><span class="mono">${v.te_beoordelen}</span> te beoordelen</span>` : ""}</span>`).join("")}
          ${m.gearchiveerd ? `<span><span class="mono">${m.gearchiveerd}</span> in archief</span>` : ""}
        </div></div>
        <div class="knoppen">
          ${open ? `<button class="knop klein" data-actie="openVersie" data-id="${open.id}">Openen</button>` : ""}
          ${act ? `<button class="knop stil klein" data-actie="openVersie" data-id="${act.id}">Actuele bekijken</button>` : ""}
          ${!open && act ? `<button class="knop licht klein" data-actie="nieuweVersie" data-id="${m.module_id}">Nieuwe versie</button>` : ""}
        </div></div>`
    }).join("")}${modules.length ? "</div>" : ""}`
}

async function versieDetail(vid) {
  const { versie: v, verschil, ongewijzigd, proefgroep, impact } = await api(`/api/beheer/versies/${vid}`)
  window._versie = { v, verschil }
  const tel = (s) => verschil.filter((d) => d.soort === s).length
  const bewerkbaar = v.status === "concept" || v.status === "proef"
  const teBeoordelen = tel("te_beoordelen")
  inhoud.innerHTML = `
    <p><a href="#versies" data-actie="terugVersies">← Alle modules</a></p>
    <p class="label"><span class="mono">${esc(v.code)}</span> · ${esc(v.module)}</p>
    <h1>Versie <span class="mono">${esc(v.label)}</span> ${versieStatus[v.status]}</h1>
    <p>${v.vorige_label ? `Vergeleken met <span class="mono">${esc(v.vorige_label)}</span>: ` : "Eerste versie: "}
      <strong>${tel("nieuw")} nieuw, ${tel("inhoudelijk")} inhoudelijk gewijzigd, ${tel("redactioneel")} redactioneel gewijzigd, ${tel("weggevallen")} weggevallen</strong>${tel("verplaatst") ? `, ${tel("verplaatst")} verplaatst` : ""}, ${ongewijzigd} ongewijzigd.
      ${teBeoordelen ? `<br><span class="status s-aandacht">${teBeoordelen} wijziging${teBeoordelen === 1 ? "" : "en"} nog te beoordelen voor publicatie.</span>` : ""}</p>
    <div class="paneel" style="margin-top:12px">
      <span class="label">Wijzigingsnota voor cursisten</span>
      <p style="margin:6px 0">${v.wijzigingsnota ? esc(v.wijzigingsnota) : `<span class="zacht">Nog geen nota.</span>`}</p>
      ${bewerkbaar ? `<button class="knop stil klein" data-actie="versieNota">Nota wijzigen</button>` : ""}
    </div>

    <h2>01 Wat wijzigt</h2>
    <p class="klein zacht"><strong>Inhoudelijk</strong>: cursisten moeten de les of vraag opnieuw doen. <strong>Redactioneel</strong>: tekst of beeld verbeterd, afgerond blijft afgerond.</p>
    ${verschil.length ? `<div class="scroll-x paneel" style="padding:0"><table class="eenvoudig">
      <thead><tr><th>Soort</th><th>Onderdeel</th><th>Titel</th><th>Nota</th>${bewerkbaar ? "<th></th>" : ""}</tr></thead>
      <tbody>${verschil.map((d, i) => `<tr>
        <td><span class="status ${soortTekst[d.soort]?.[0] || ""}">${soortTekst[d.soort]?.[1] || esc(d.soort)}</span></td>
        <td>${d.onderdeel === "les" ? "les" : `vraag${d.toets ? ` <span class="zacht klein">(${esc(d.toets)})</span>` : ""}`}</td>
        <td>${esc(d.titel)} <span class="mono zacht klein">${esc(d.sleutel)}</span></td>
        <td class="klein">${esc(d.nota || "")}</td>
        ${bewerkbaar ? `<td>${d.nieuw_id && ["te_beoordelen", "inhoudelijk", "redactioneel"].includes(d.soort) ? `<button class="knop ${d.soort === "te_beoordelen" ? "" : "stil"} klein" data-actie="beoordeel" data-i="${i}">Beoordelen</button>` : ""}</td>` : ""}
      </tr>`).join("")}</tbody></table></div>`
      : `<div class="leeg">Geen verschillen${v.vorige_label ? "" : " (nog geen lessen)"}. Lessen en toetsvragen voeg je toe in de inhoudseditor (volgende stap).</div>`}

    ${bewerkbaar ? `
    <h2>02 Proefgroep</h2>
    <p class="klein zacht">Als proefversie zien enkel deze personen of ondernemingen de nieuwe versie. Anderen blijven op de actuele versie.</p>
    ${proefgroep.length ? `<div class="lijst">${proefgroep.map((p) => `<div class="rij"><div><div class="titel">${esc(p.naam)} <span class="tag">${p.soort}</span></div></div>
      <div class="knoppen"><button class="knop stil klein" data-actie="proefWeg" data-id="${p.id}">Verwijderen</button></div></div>`).join("")}</div>` : `<div class="leeg">Nog niemand in de proefgroep.</div>`}
    <div class="knoppen" style="margin-top:8px"><button class="knop licht klein" data-actie="proefToevoegen">Toevoegen aan proefgroep</button></div>

    <h2>03 Publiceren</h2>
    <div class="lijst">
      <div class="rij"><div><div class="titel">Als proefversie</div><div class="meta"><span>Gaat naar de proefgroep. <span class="mono">${impact.proef.cursisten}</span> cursisten met lopende toegang worden overgezet.</span></div></div>
        <div class="knoppen"><button class="knop licht klein" data-actie="publiceer" data-status="proef" ${teBeoordelen || !proefgroep.length ? "disabled" : ""}>Publiceren als proef</button></div></div>
      <div class="rij"><div><div class="titel">Als actuele versie</div><div class="meta"><span>Vervangt de huidige versie. <span class="mono">${impact.actueel.cursisten}</span> cursisten met lopende toegang worden overgezet. <span class="mono">${impact.actueel.zonder_toegang}</span> zonder toegang blijven op hun versie tot een verlenging.</span></div></div>
        <div class="knoppen"><button class="knop klein" data-actie="publiceer" data-status="actueel" ${teBeoordelen ? "disabled" : ""}>Publiceren als actueel</button></div></div>
    </div>` : ""}`
}

// =============== INSTELLINGEN ===============
tabs.instellingen = async () => {
  productenCache = null
  const [lijst, { instellingen }, { beheerders }] = await Promise.all([
    producten(),
    api("/api/beheer/instellingen"),
    api("/api/beheer/beheerders"),
  ])
  window._producten = Object.fromEntries(lijst.map((p) => [p.id, p]))
  const inst = Object.fromEntries(instellingen.map((i) => [i.sleutel, i.waarde]))
  const sup = isSuper()
  const groep = (t, titel) => {
    const rijen = lijst.filter((p) => p.type === t)
    return `<h3 style="margin:16px 0 6px">${titel}</h3><div class="lijst">${rijen.map((p) => `
      <div class="rij">
        <div>
          <div class="titel">${esc(p.naam)} ${!p.actief ? `<span class="status s-indicatief">niet te koop</span>` : ""}</div>
          <div class="meta">
            <span class="mono">${esc(p.code)}</span>
            <span class="${p.prijs_excl_btw === null ? "status s-aandacht" : "mono"}">${p.prijs_excl_btw === null ? "prijs niet ingesteld" : `${euro(p.prijs_excl_btw)} excl. btw`}</span>
            <span>${esc(periodeTekst(p.periode, p.geldigheid_maanden))}</span>
            ${p.type !== "abonnement" && p.prijs_excl_btw !== null ? `<span>verlenging <span class="mono">${euro((p.prijs_excl_btw * inst.verlenging_prijs_pct) / 100)}</span>/maand</span>` : ""}
            <span>${p.alle_modules ? "alle modules" : `<span class="mono">${p.modules}</span> module${p.modules === 1 ? "" : "s"}`}</span>
            <span>actieve rechten <span class="mono">${p.actieve_rechten}</span></span>
          </div>
        </div>
        ${sup ? `<div class="knoppen"><button class="knop licht klein" data-actie="wijzigProduct" data-id="${p.id}">Wijzigen</button></div>` : ""}
      </div>`).join("")}</div>`
  }
  inhoud.innerHTML = `
    <h1>Instellingen</h1>
    ${!sup ? `<div class="melding">Alleen de superadmin kan prijzen, voorwaarden en beheerders wijzigen.</div>` : ""}

    <h2>01 Prijzen en toegang</h2>
    <p class="zacht klein">Prijzen excl. btw (${getalTekst(inst.btw_pct)} % btw). Nieuwe prijzen gelden voor nieuwe aanvragen; het bedrag van bestaande aanvragen blijft.</p>
    ${groep("traject", "Trajecten en volledige cursus")}${groep("module", "Losse modules")}${groep("abonnement", "Abonnementen")}

    <h2>02 Verlenging</h2>
    <form id="verlengform" class="paneel" style="max-width:640px">
      <div class="velden twee">
        <label class="veld"><span class="label">Duur per verlenging (maanden)</span><input name="verlenging_maanden" type="number" min="1" max="12" class="mono" value="${inst.verlenging_maanden}" ${sup ? "" : "disabled"}></label>
        <label class="veld"><span class="label">Prijs per verlenging (% van de prijs)</span><input name="verlenging_prijs_pct" type="number" min="0" max="100" class="mono" value="${inst.verlenging_prijs_pct}" ${sup ? "" : "disabled"}></label>
        <label class="veld"><span class="label">Maximaal aantal verlengingen</span><input name="verlenging_max" type="number" min="0" max="12" class="mono" value="${inst.verlenging_max}" ${sup ? "" : "disabled"}></label>
        <label class="veld"><span class="label">Aanvragen kan tot (maanden na start)</span><input name="verlenging_venster_maanden" type="number" min="1" max="24" class="mono" value="${inst.verlenging_venster_maanden}" ${sup ? "" : "disabled"}></label>
        <label class="veld"><span class="label">Btw (%)</span><input name="btw_pct" type="number" min="0" max="30" class="mono" value="${inst.btw_pct}" ${sup ? "" : "disabled"}></label>
      </div>
      <p class="klein zacht">Nu: ${inst.verlenging_maanden} maand per verlenging voor ${inst.verlenging_prijs_pct} % van de oorspronkelijke prijs, maximaal ${inst.verlenging_max} keer, aan te vragen binnen ${inst.verlenging_venster_maanden} maanden na de start.</p>
      ${sup ? `<button class="knop" type="submit">Opslaan</button>` : ""}
    </form>

    <h2>03 Meldingen per mail en demotoegang</h2>
    <form id="meldform" class="paneel" style="max-width:640px">
      <label class="veld"><span class="label">Ontvangers (komma tussen de adressen; leeg = de superadmins)</span><input name="melding_email" maxlength="600" value="${esc(inst.melding_email ?? "")}" placeholder="naam@bedrijf.be, collega@bedrijf.be" ${sup ? "" : "disabled"}></label>
      <label class="check"><input type="checkbox" name="melding_demo" ${inst.melding_demo !== false ? "checked" : ""} ${sup ? "" : "disabled"}><span>Mail bij elke nieuwe demo-aanvraag</span></label>
      <label class="check"><input type="checkbox" name="melding_aanvraag" ${inst.melding_aanvraag !== false ? "checked" : ""} ${sup ? "" : "disabled"}><span>Mail bij elke nieuwe aanvraag (inschrijving, gratis demotoegang, bestelling, verlenging)</span></label>
      <label class="check"><input type="checkbox" name="dagrapport" ${inst.dagrapport !== false ? "checked" : ""} ${sup ? "" : "disabled"}><span>Elke ochtend een rapport over het gebruik (rond 7 uur)</span></label>
      <label class="veld" style="max-width:280px;margin-top:12px"><span class="label">Gratis demotoegang (dagen)</span><input name="demo_dagen" type="number" min="1" max="60" class="mono" value="${inst.demo_dagen ?? 7}" ${sup ? "" : "disabled"}></label>
      <p class="klein zacht">Gratis demotoegang: de bezoeker vinkt dit aan op het inschrijfformulier, jij activeert in Aanvragen. Na afloop vraagt hij via een link nog evenveel dagen aan; jij keurt goed.</p>
      <div class="knoppen">${sup ? `<button class="knop" type="submit">Opslaan</button>` : ""}<button class="knop licht" type="button" id="rapportnu">Rapport nu naar mij sturen</button></div>
    </form>

    <h2>04 Beheerders</h2>
    <div class="lijst">${beheerders.map((b) => `<div class="rij"><div>
      <div class="titel">${esc(b.gebruikersnaam || b.email)} <span class="tag">${b.rol}</span> ${!b.actief ? `<span class="status s-indicatief">uitgeschakeld</span>` : ""}</div>
      <div class="meta"><span>${esc(b.email)}</span><span>laatst aangemeld <span class="mono">${tijdstip(b.laatst_aangemeld_op)}</span></span></div></div>
      ${sup && b.id !== ik.id ? `<div class="knoppen"><button class="knop stil klein" data-actie="beheerderActief" data-id="${b.id}" data-actief="${b.actief ? "0" : "1"}">${b.actief ? "Uitschakelen" : "Inschakelen"}</button></div>` : ""}
    </div>`).join("")}</div>
    ${sup ? `<div class="knoppen" style="margin-top:8px"><button class="knop licht klein" data-actie="beheerderToevoegen">Beheerder toevoegen</button></div>` : ""}

    <h2>05 Mijn wachtwoord</h2>
    <form id="wwform" class="paneel" style="max-width:520px">
      <label class="veld"><span class="label">Huidig wachtwoord</span><input type="password" name="huidig" autocomplete="current-password" required></label>
      <label class="veld"><span class="label">Nieuw wachtwoord (minstens 12 tekens)</span><input type="password" name="nieuw" minlength="12" autocomplete="new-password" required></label>
      <button class="knop" type="submit">Wijzigen</button>
    </form>`

  $("#verlengform").addEventListener("submit", async (e) => {
    e.preventDefault()
    try {
      await api("/api/beheer/instellingen", { methode: "POST", data: Object.fromEntries(new FormData(e.target)) })
      toast("Instellingen opgeslagen")
      herlaad()
    } catch (err) {
      toast(err.message, true)
    }
  })
  $("#meldform").addEventListener("submit", async (e) => {
    e.preventDefault()
    const f = e.target
    try {
      await api("/api/beheer/instellingen/meldingen", {
        methode: "POST",
        data: { melding_email: f.melding_email.value, melding_demo: f.melding_demo.checked, melding_aanvraag: f.melding_aanvraag.checked, dagrapport: f.dagrapport.checked, demo_dagen: Number(f.demo_dagen.value) },
      })
      toast("Instellingen opgeslagen")
      herlaad()
    } catch (err) {
      toast(err.message, true)
    }
  })
  $("#rapportnu").addEventListener("click", async (e) => {
    e.target.disabled = true
    try {
      const r = await api("/api/beheer/rapport", { methode: "POST" })
      toast(`Rapport verstuurd naar ${r.naar.join(", ")}`)
    } catch (err) {
      toast(err.message, true)
    } finally {
      e.target.disabled = false
    }
  })
  $("#wwform").addEventListener("submit", async (e) => {
    e.preventDefault()
    try {
      await api("/api/wachtwoord", { methode: "POST", data: Object.fromEntries(new FormData(e.target)) })
      e.target.reset()
      toast("Wachtwoord gewijzigd")
    } catch (err) {
      toast(err.message, true)
    }
  })
}
const getalTekst = (n) => String(n).replace(".", ",")

// =============== LOGBOEK ===============
const actieNamen = {
  aanvraag_geactiveerd: "Aanvraag geactiveerd", aanvraag_gefactureerd: "Factuur genoteerd", aanvraag_geweigerd: "Aanvraag geweigerd",
  recht_verlengd: "Toegang verlengd", recht_status: "Status gewijzigd", plaats_toegewezen: "Plaats toegewezen",
  plaats_ingetrokken: "Plaats ingetrokken", cursist_toegevoegd: "Persoon toegevoegd", plaatsen_gewijzigd: "Aantal plaatsen gewijzigd",
  product_gewijzigd: "Product gewijzigd", gebruiker_actief: "Persoon (de)geactiveerd",
  versie_aangemaakt: "Nieuwe versie", versie_gepubliceerd: "Versie gepubliceerd", verlenging_aangevraagd: "Verlenging aangevraagd",
  instellingen_gewijzigd: "Instellingen gewijzigd", beheerder_toegevoegd: "Beheerder toegevoegd", beheerder_actief: "Beheerder (de)geactiveerd",
  uitnodiging_gemaakt: "Uitnodiging gemaakt", account_geactiveerd: "Account geactiveerd", wachtwoord_gewijzigd: "Wachtwoord gewijzigd",
  locatie_toegevoegd: "Locatie toegevoegd", rol_gewijzigd: "Rol gewijzigd",
  cursus_online: "Cursus online", cursus_offline: "Cursus offline", cursus_startpagina: "Startpagina gewijzigd",
  demo_gedeactiveerd: "Demo gedeactiveerd", demo_geactiveerd: "Demo geactiveerd", demo_verwijderd: "Demo-bezoeker verwijderd",
  demo_hernieuwing_gevraagd: "Demotoegang: hernieuwing gevraagd",
}
// =============== DEMO-BEZOEKERS ===============
// Wie het demoformulier invulde (naam, e-mail, telefoon), welke demo's hij opende en hoe vaak.
tabs.demo = async () => {
  const { bezoekers } = await api("/api/beheer/demo")
  window._demo = Object.fromEntries(bezoekers.map((b) => [b.id, b]))
  const via = { mail: "mail", "mail+sms": "mail en sms", mislukt: "mail mislukt, geen toegang", direct: "zonder mail (oud, vervallen)" }
  const uit = bezoekers.filter((b) => b.gedeactiveerd_op).length
  inhoud.innerHTML = `<h1>Demo-bezoekers</h1>
    <p class="zacht klein">Wie een demo wil bekijken, vult naam, e-mail en telefoon in en krijgt per mail een persoonlijke link en code. Zonder link of code geen toegang. Geopend = link of code gebruikt.
      De demo is publiek: iedereen die de demopagina opent, kan het formulier invullen. <strong>Deactiveren</strong> sluit de demo voor dat e-mailadres (alle lijnen, ook nieuwe aanvragen); <strong>verwijderen</strong> wist de lijn.</p>
    <div class="balk"><button class="knop licht klein" id="democsv" ${bezoekers.length ? "" : "disabled"}>Download als CSV</button>
      <span class="zacht klein">${bezoekers.length} aanvragen · ${bezoekers.filter((b) => b.bevestigd_op).length} geopend${uit ? ` · ${uit} gedeactiveerd` : ""}</span></div>
    ${bezoekers.length ? `<div class="scroll-x paneel" style="padding:0"><table class="eenvoudig">
      <thead><tr><th>Aangevraagd</th><th>Naam</th><th>Contact</th><th>Onderneming</th><th>Demo</th><th>Geopend</th><th class="num">Bezoeken</th><th>Laatst</th><th></th></tr></thead>
      <tbody>${bezoekers.map((b) => `<tr${b.gedeactiveerd_op ? ` style="opacity:.6"` : ""}>
        <td class="mono klein">${tijdstip(b.aangevraagd_op)}</td>
        <td>${esc(b.naam)}</td>
        <td class="klein"><a href="mailto:${esc(b.email)}">${esc(b.email)}</a><br><a class="mono" href="tel:${esc(b.telefoon)}">${esc(b.telefoon)}</a></td>
        <td class="klein">${esc(b.onderneming || "")}</td>
        <td class="mono klein">${esc(b.cursus)}${b.taal === "fr" ? " (FR)" : ""}${(b.cursussen_bekeken || []).filter((c) => c !== b.cursus).length ? `<br><span class="zacht">ook ${esc(b.cursussen_bekeken.filter((c) => c !== b.cursus).join(", "))}</span>` : ""}</td>
        <td class="klein">${b.gedeactiveerd_op ? `<span class="status s-aandacht">gedeactiveerd</span>` : b.bevestigd_op ? `<span class="status s-conform">ja</span>` : `<span class="status s-indicatief">nog niet</span>`}<br><span class="zacht">${esc(via[b.verstuurd_via] || "")}</span></td>
        <td class="num mono">${b.bezoeken}</td>
        <td class="mono klein">${b.laatst_bezocht_op ? tijdstip(b.laatst_bezocht_op) : ""}</td>
        <td><div class="knoppen" style="flex-wrap:nowrap">
          ${b.gedeactiveerd_op
            ? `<button class="knop licht klein" data-actie="demoActief" data-id="${b.id}" data-actief="1">Activeren</button>`
            : `<button class="knop stil klein" data-actie="demoActief" data-id="${b.id}" data-actief="0">Deactiveren</button>`}
          <button class="knop gevaar klein" data-actie="demoVerwijder" data-id="${b.id}" title="Lijn verwijderen" aria-label="Lijn verwijderen">Verwijderen</button>
        </div></td></tr>`).join("")}</tbody>
    </table></div>` : `<div class="leeg">Nog geen aanvragen voor een demo.</div>`}`
  $("#democsv")?.addEventListener("click", () => {
    const kol = ["aangevraagd_op", "naam", "email", "telefoon", "onderneming", "cursus", "taal", "bevestigd_op", "bezoeken", "laatst_bezocht_op", "cursussen_bekeken", "gedeactiveerd_op"]
    const cel = (v) => `"${String(Array.isArray(v) ? v.join(" ") : v ?? "").replace(/"/g, '""')}"`
    const csv = "\ufeff" + [kol.join(";"), ...bezoekers.map((b) => kol.map((k) => cel(b[k])).join(";"))].join("\r\n")
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    a.download = `demo-bezoekers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
  })
}

acties.demoActief = ({ id, actief }) => {
  const b = window._demo?.[id]
  if (!b) return
  const aan = actief === "1"
  const lijnen = Object.values(window._demo).filter((x) => x.email.toLowerCase() === b.email.toLowerCase()).length
  dialoog({
    titel: aan ? "Demotoegang activeren" : "Demotoegang deactiveren",
    inhoud: aan
      ? `<p><strong>${esc(b.naam)}</strong> (${esc(b.email)}) kan de demo weer openen met de bestaande link of in de browser waar de demo al open stond, en kan een nieuwe link aanvragen.</p>`
      : `<p><strong>${esc(b.naam)}</strong> (${esc(b.email)}) kan de demo niet meer openen: de link, de code en de browser waarin de demo open stond, werken niet meer. Een nieuwe aanvraag met dit adres wordt geweigerd.</p>
         ${lijnen > 1 ? `<p class="klein zacht">Geldt voor alle ${lijnen} lijnen met dit e-mailadres.</p>` : ""}`,
    knop: aan ? "Activeren" : "Deactiveren",
    klasse: aan ? "knop" : "knop gevaar",
    bij: async () => {
      await api(`/api/beheer/demo/${id}/actief`, { methode: "POST", data: { actief: aan } })
      toast(aan ? "Demotoegang geactiveerd" : "Demotoegang gedeactiveerd")
      herlaad()
    },
  })
}

acties.demoVerwijder = ({ id }) => {
  const b = window._demo?.[id]
  if (!b) return
  dialoog({
    titel: "Lijn verwijderen",
    inhoud: `<p>De aanvraag van <strong>${esc(b.naam)}</strong> (${esc(b.email)}, ${esc(b.cursus)}, ${tijdstip(b.aangevraagd_op)}) wordt gewist. Dit kun je niet ongedaan maken.</p>
      <p class="klein zacht">De link en de code van deze aanvraag werken daarna niet meer. Wil je ook nieuwe aanvragen van dit adres tegenhouden, kies dan <strong>Deactiveren</strong>.</p>`,
    knop: "Verwijderen",
    klasse: "knop gevaar",
    bij: async () => {
      await api(`/api/beheer/demo/${id}/verwijder`, { methode: "POST" })
      toast("Lijn verwijderd")
      herlaad()
    },
  })
}

tabs.logboek = async () => {
  const { logboek } = await api("/api/beheer/logboek")
  inhoud.innerHTML = `<h1>Logboek</h1><p class="zacht klein">Laatste 200 acties.</p>
    ${logboek.length ? `<div class="scroll-x paneel" style="padding:0"><table class="eenvoudig">
      <thead><tr><th>Tijdstip</th><th>Actie</th><th>Details</th></tr></thead>
      <tbody>${logboek.map((l) => `<tr><td class="mono">${tijdstip(l.tijdstip)}</td><td>${esc(actieNamen[l.actie] || l.actie)}</td>
        <td class="mono klein">${esc(Object.entries(l.details || {}).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${k}: ${v}`).join(" · "))}</td></tr>`).join("")}</tbody>
    </table></div>` : `<div class="leeg">Nog geen acties.</div>`}`
}

// =============== MELDINGEN (foutmelder) ===============
const MELDSTATUS = ["Nieuw", "In behandeling", "Opgelost", "Later", "Niet weerhouden"]
const meldStatus = (s) =>
  ({
    Nieuw: `<span class="status s-concept">nieuw</span>`,
    "In behandeling": `<span class="status s-aandacht">in behandeling</span>`,
    Opgelost: `<span class="status s-conform">opgelost</span>`,
    Later: `<span class="status s-indicatief">later</span>`,
    "Niet weerhouden": `<span class="status s-indicatief">niet weerhouden</span>`,
  })[s] ?? esc(s)
let meldFilter = "open"
tabs.meldingen = async () => {
  const { meldingen, tellers } = await api(`/api/meldingen/beheer?status=${encodeURIComponent(meldFilter)}`)
  window._meldingen = Object.fromEntries(meldingen.map((m) => [m.id, m]))
  const filters = [["open", `Open (${tellers.open})`], ...MELDSTATUS.map((x) => [x, x]), ["alle", "Alle"]]
  inhoud.innerHTML = `<h1>Meldingen</h1>
    <p class="zacht klein">Wat gebruikers melden met de knop <em>Fout melden</em> op de site en in de cursussen.</p>
    <div class="balk">${filters.map(([k, l]) => `<button class="knop ${meldFilter === k ? "" : "stil"} klein" data-actie="meldFilter" data-f="${esc(k)}">${esc(l)}</button>`).join("")}</div>
    ${meldingen.length ? `<div class="lijst">${meldingen.map((m) => `<div class="rij">
        <div><div class="titel"><span class="mono">${esc(m.nummer)}</span> · ${esc(m.titel)}</div>
          <div class="meta"><span>${esc(m.ernst)}</span>${meldStatus(m.status)}
            <span>${esc((m.context && (m.context.cursus ? m.context.cursus + " · " : "") + (m.context.scherm || m.context.adres)) || "")}</span>
            <span>${esc(m.gebruiker || m.email || "anoniem")}</span><span class="mono">${tijdstip(m.aangemaakt_op)}</span>
            ${m.met_afbeelding ? "<span>met schermafbeelding</span>" : ""}</div></div>
        <div class="knoppen"><button class="knop stil klein" data-actie="meldDetail" data-id="${m.id}">Bekijken</button></div>
      </div>`).join("")}</div>` : `<div class="leeg">Geen meldingen in deze lijst.</div>`}`
}
async function vernieuwMeldteller() {
  try {
    const { tellers } = await api("/api/meldingen/beheer?status=Nieuw")
    $("#teller-meldingen").textContent = tellers.nieuw ? tellers.nieuw : ""
  } catch {}
}

// =============== ACTIES ===============

acties.meldFilter = ({ f }) => {
  meldFilter = f
  herlaad()
}
acties.meldDetail = async ({ id }) => {
  let m
  try {
    m = (await api(`/api/meldingen/beheer/${id}`)).melding
  } catch (err) {
    return toast(err.message, true)
  }
  const c = m.context || {}
  const r = (l, v, mono) => (v ? `<tr><th>${l}</th><td class="${mono ? "mono" : ""}">${esc(v)}</td></tr>` : "")
  dialoog({
    titel: `Melding ${m.nummer}`,
    inhoud: `<p style="margin-top:0"><strong>${esc(m.titel)}</strong><br><span class="klein">${esc(m.ernst)}</span> ${meldStatus(m.status)}</p>
      ${m.omschrijving ? `<p class="label" style="margin:10px 0 2px">Wat deed en zag de gebruiker</p><p style="margin:0;white-space:pre-wrap">${esc(m.omschrijving)}</p>` : ""}
      ${m.verwacht ? `<p class="label" style="margin:10px 0 2px">Wat werd verwacht</p><p style="margin:0;white-space:pre-wrap">${esc(m.verwacht)}</p>` : ""}
      <table class="eenvoudig" style="margin-top:12px"><tbody>
        ${r("Scherm", c.scherm)}${r("Adres", c.adres, true)}${r("Cursus", c.cursus)}${r("Les", c.les, true)}${r("Onderdeel", c.onderdeel)}
        ${r("Gemeld door", m.gebruiker ? `${m.gebruiker} (${m.rol})` : m.email || m.naam || "anoniem")}${r("E-mail", m.gebruiker_email || m.email)}
        ${r("Venster", [c.venster, c.browser].filter(Boolean).join(" · "))}${r("Versie", c.versie, true)}${r("Gemeld op", tijdstip(m.aangemaakt_op), true)}
      </tbody></table>
      ${m.afbeelding ? `<p class="label" style="margin:12px 0 4px">Schermafbeelding</p><a href="${m.afbeelding}" target="_blank" rel="noopener"><img src="${m.afbeelding}" alt="Schermafbeelding bij de melding" style="width:100%;border:1px solid var(--lijn);border-radius:var(--r)"></a>` : ""}
      ${c.adres ? `<p class="klein"><a href="${esc(c.adres)}" target="_blank" rel="noopener">Pagina openen</a></p>` : ""}
      <label class="veld" style="margin-top:12px"><span class="label">Status</span><select name="status">${MELDSTATUS.map((x) => `<option${x === m.status ? " selected" : ""}>${x}</option>`).join("")}</select></label>
      <label class="veld"><span class="label">Antwoord aan de gebruiker</span><textarea name="antwoord" maxlength="4000">${esc(m.antwoord || "")}</textarea></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/meldingen/beheer/${id}`, { methode: "POST", data: fd })
      toast("Melding bijgewerkt")
      herlaad()
      vernieuwMeldteller()
    },
  })  // de dialoog begint bovenaan (de focus op het statusveld zou anders naar beneden scrollen)
  requestAnimationFrame(() => { dlg.scrollTop = 0; $("#dialooginhoud").scrollTop = 0 })
}

acties.aanvraagDetail = ({ id }) => {
  const a = window._aanvragen[id]
  const r = (l, v, mono) => (v ? `<tr><th>${l}</th><td class="${mono ? "mono" : ""}">${esc(v)}</td></tr>` : "")
  dialoog({
    titel: "Aanvraag",
    inhoud: `<table class="eenvoudig"><tbody>
      ${r("Type", { centrale: "Onderneming", individueel: "Persoon", verlenging: isOnderneming(a) ? "Verlenging (onderneming)" : "Verlenging (persoon)" }[a.type])}
      ${r(isOnderneming(a) ? "Onderneming" : "Factuur op bedrijf", a.organisatie_naam)}${r("Btw-nummer", a.btw_nummer, true)}
      ${r("Naam", [a.voornaam, a.achternaam].filter(Boolean).join(" "))}${r("E-mail", a.email)}${r("Telefoon", a.telefoon, true)}
      ${r("Facturatieadres", a.adres)}${r("Product", a.product)}
      ${a.type === "verlenging" ? r("Soort", "Verlenging van 1 maand op een bestaand toegangsrecht") : r("Prijs", a.prijs_excl_btw !== null ? `${euro(a.prijs_excl_btw)} excl. btw · ${periodeTekst(a.periode, a.geldigheid_maanden)}` : "prijs niet ingesteld")}
      ${a.type === "centrale" ? r("Plaatsen", String(a.aantal_plaatsen), true) : ""}
      ${r("Te factureren", a.bedrag_excl_btw !== null ? `${euro(a.bedrag_excl_btw)} excl. btw` : "", true)}
      ${r("Opmerking", a.opmerking)}${r("Ingediend", tijdstip(a.ingediend_op), true)}${r("Factuur", a.factuurnummer, true)}
    </tbody></table>`,
  })
}

acties.factureer = ({ id }) =>
  dialoog({
    titel: "Factuurnummer noteren",
    inhoud: `<p class="klein zacht">Maak de factuur in je boekhoudtool en noteer hier het nummer. De aanvraag krijgt de status gefactureerd.</p>
      <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" required maxlength="60" class="mono"></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/beheer/aanvragen/${id}/factureer`, { methode: "POST", data: fd })
      toast("Factuurnummer opgeslagen")
      herlaad()
    },
  })

acties.activeer = ({ id }) => {
  const a = window._aanvragen[id]
  dialoog({
    titel: a.demo ? (a.type === "verlenging" ? "Demotoegang hernieuwen" : "Gratis demotoegang activeren") : "Toegang activeren",
    inhoud: a.demo
      ? a.type === "verlenging"
        ? `<p><strong>${esc([a.voornaam, a.achternaam].filter(Boolean).join(" ") || a.email)}</strong> krijgt opnieuw <span class="mono">${a.demo_dagen}</span> dagen gratis toegang tot <strong>${esc(a.product)}</strong>, vanaf vandaag tot en met <span class="mono">${datum(plusDagen(a.demo_dagen - 1))}</span>.</p>
          <input type="hidden" name="start_datum" value="${vandaag()}">
          <p class="klein zacht">De persoon krijgt een mail (als de mail ingesteld is).</p>`
        : `<p><strong>${esc([a.voornaam, a.achternaam].join(" "))}</strong>${a.organisatie_naam ? ` (${esc(a.organisatie_naam)})` : ""} krijgt <span class="mono">${a.demo_dagen}</span> dagen gratis toegang tot <strong>${esc(a.product)}</strong>. Geen factuur.</p>
          <label class="veld" style="max-width:240px"><span class="label">Startdatum</span><input name="start_datum" type="date" value="${vandaag()}" required></label>
          <p class="klein zacht">Na activatie krijgt de persoon een mail met de link om een wachtwoord te kiezen (als de mail ingesteld is); je ziet de link ook hier. Na afloop kan hij via Mijn leerlijn nog dagen aanvragen.</p>`
      : a.type === "verlenging"
      ? `<p>De toegang tot <strong>${esc(a.product)}</strong> van <strong>${esc(a.organisatie_naam || a.voornaam || a.email)}</strong> wordt met 1 maand verlengd, vanaf het huidige einde.</p>
      <input type="hidden" name="start_datum" value="${vandaag()}">
      <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" maxlength="60" class="mono" value="${esc(a.factuurnummer || "")}"></label>`
      : `<p><strong>${esc(a.type === "centrale" ? a.organisatie_naam : [a.voornaam, a.achternaam].join(" "))}</strong>${a.type !== "centrale" && a.organisatie_naam ? ` (factuur op ${esc(a.organisatie_naam)})` : ""} krijgt toegang tot <strong>${esc(a.product)}</strong>${a.type === "centrale" ? ` met <span class="mono">${a.aantal_plaatsen}</span> plaatsen` : ""}.</p>
      <p class="klein zacht">Geldigheid: ${esc(periodeTekst(a.periode, a.geldigheid_maanden))}.</p>
      <div class="velden twee">
        <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" maxlength="60" class="mono" value="${esc(a.factuurnummer || "")}"></label>
        <label class="veld"><span class="label">Startdatum</span><input name="start_datum" type="date" value="${vandaag()}" required></label>
      </div>
      ${a.type === "centrale" ? `<p class="klein zacht">De contactpersoon wordt beheerder van de onderneming en maakt zelf logins aan voor de medewerkers. Na activatie krijg je een uitnodigingslink om door te sturen.</p>` : `<p class="klein zacht">Na activatie krijg je een uitnodigingslink om door te sturen.</p>`}`,
    knop: "Activeren",
    bij: async (fd) => {
      const r = await api(`/api/beheer/aanvragen/${id}/activeer`, { methode: "POST", data: fd })
      herlaad()
      if (r.uitnodiging) {
        dialoog({ titel: "Toegang geactiveerd", inhoud: (r.gemaild ? `<div class="melding">De uitnodiging is gemaild naar ${esc(a.email)}.</div>` : "") + uitnodigingHtml(r.uitnodiging, r.uitnodiging.wie) })
        koppelKopieer()
        return false
      }
      toast(a.demo ? (r.gemaild ? `Demotoegang geactiveerd, mail verstuurd naar ${a.email}` : "Demotoegang geactiveerd (geen mail verstuurd)") : "Toegang geactiveerd")
    },
  })
}
const plusDagen = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

acties.weiger = ({ id }) =>
  dialoog({
    titel: "Aanvraag weigeren",
    inhoud: `<label class="veld"><span class="label">Reden (intern)</span><textarea name="reden" maxlength="300"></textarea></label>`,
    knop: "Weigeren",
    klasse: "knop gevaar",
    bij: async (fd) => {
      await api(`/api/beheer/aanvragen/${id}/weiger`, { methode: "POST", data: fd })
      toast("Aanvraag geweigerd")
      herlaad()
    },
  })

acties.verleng = ({ id, titel }) => {
  const r = window._rechten?.[id]
  const standaard = r?.periode === "maand" ? "1" : "12"
  dialoog({
    titel: `Verlengen · ${titel || ""}`,
    inhoud: `
      ${r ? `<p class="klein">Huidig einde: <span class="mono">${r.eind_datum ? datum(r.eind_datum) : "onbeperkt"}</span>. Verlenging start op het huidige einde, of vandaag als de toegang al verlopen is.</p>` : `<p class="klein">Verlenging start op het huidige einde, of vandaag als de toegang al verlopen is.</p>`}
      <div class="velden twee">
        <label class="veld"><span class="label">Verlengen met</span>
          <select name="maanden">
            ${[1, 3, 6, 12, 24].map((m) => `<option value="${m}" ${String(m) === standaard ? "selected" : ""}>${m} maand${m === 1 ? "" : "en"}</option>`).join("")}
            <option value="">Tot een datum…</option>
          </select></label>
        <label class="veld"><span class="label">Of tot datum</span><input name="eind_datum" type="date"></label>
      </div>
      <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" maxlength="60" class="mono"></label>
      <label class="veld"><span class="label">Opmerking</span><input name="opmerking" maxlength="300"></label>`,
    knop: "Verlengen",
    bij: async (fd) => {
      const data = { factuurnummer: fd.factuurnummer, opmerking: fd.opmerking }
      if (fd.eind_datum) data.eind_datum = fd.eind_datum
      else if (fd.maanden) data.maanden = Number(fd.maanden)
      else throw new Error("Kies een aantal maanden of een einddatum.")
      const res = await api(`/api/beheer/rechten/${id}/verleng`, { methode: "POST", data })
      toast(`Verlengd tot ${datum(res.eind_datum)}`)
      herlaad()
    },
  })
}

acties.rechtMeer = async ({ id }) => {
  const r = window._rechten[id]
  const { verlengingen } = await api(`/api/beheer/rechten/${id}/verlengingen`)
  dialoog({
    titel: r.klant || r.email,
    inhoud: `
      <p><strong>${esc(r.product)}</strong> · ${rechtStatus(r)}</p>
      <p class="klein">Periode <span class="mono">${datum(r.start_datum)}</span> – <span class="mono">${r.eind_datum ? datum(r.eind_datum) : "onbeperkt"}</span>${r.factuurnummer ? ` · factuur <span class="mono">${esc(r.factuurnummer)}</span>` : ""}</p>
      ${r.product_type !== "abonnement" ? `<p class="klein">Verlengingen <span class="mono">${r.verlengingen}/${r.verlengingen_max}</span> · aan te vragen tot <span class="mono">${datum(r.aanvragen_tot)}</span> · prijs per verlenging <span class="mono">${r.verlenging_prijs === null ? "—" : euro(r.verlenging_prijs)}</span> excl. btw</p>` : ""}
      <div class="knoppen" style="margin:12px 0">
        ${r.product_type !== "abonnement" && r.status !== "ingetrokken" && r.verlengingen < r.verlengingen_max && r.aanvragen_tot >= vandaag()
          ? `<button type="button" class="knop licht klein" id="regverl">Verlenging registreren</button>` : ""}
        ${r.status === "actief" ? `<button type="button" class="knop stil klein" data-status="gepauzeerd">Pauzeren</button>` : ""}
        ${r.status !== "actief" ? `<button type="button" class="knop licht klein" data-status="actief">Opnieuw activeren</button>` : ""}
        ${r.status !== "ingetrokken" ? `<button type="button" class="knop gevaar klein" data-status="ingetrokken">Intrekken</button>` : ""}
      </div>
      <h3 style="margin-top:8px">Verlengingen</h3>
      ${verlengingen.length ? `<table class="eenvoudig"><thead><tr><th>Datum</th><th>Van</th><th>Tot</th><th>Factuur</th></tr></thead><tbody>
        ${verlengingen.map((v) => `<tr><td class="mono">${tijdstip(v.verlengd_op)}</td><td class="mono">${datum(v.oude_eind_datum)}</td><td class="mono">${datum(v.nieuwe_eind_datum)}</td><td class="mono">${esc(v.factuurnummer || "")}</td></tr>`).join("")}
      </tbody></table>` : `<p class="zacht klein">Nog niet verlengd.</p>`}`,
  })
  $("#regverl")?.addEventListener("click", () =>
    acties.verlengAanvraag({ id, prijs: r.verlenging_prijs ?? "", nr: r.verlengingen + 1, max: r.verlengingen_max, tot: r.aanvragen_tot }))
  $$("#dialooginhoud [data-status]").forEach((b) =>
    b.addEventListener("click", async () => {
      const s = b.dataset.status
      if (s === "ingetrokken" && !confirm("Toegang intrekken? De cursist(en) verliezen meteen de toegang.")) return
      try {
        await api(`/api/beheer/rechten/${id}/status`, { methode: "POST", data: { status: s } })
        dlg.close()
        toast("Status gewijzigd")
        herlaad()
      } catch (err) {
        toast(err.message, true)
      }
    }),
  )
}

acties.nieuwRecht = async () => {
  const lijst = (await producten()).filter((p) => p.actief)
  dialoog({
    titel: "Nieuw toegangsrecht",
    inhoud: `
      <p class="klein zacht">Voor een bestelling die niet via het formulier binnenkwam. Geldt meteen.</p>
      <label class="veld"><span class="label">Klant</span>
        <select name="type" id="nr-type"><option value="individueel">Persoon</option><option value="centrale">Onderneming</option></select></label>
      <div class="velden twee">
        <label class="veld"><span class="label" id="nr-bedrijf">Bedrijf (optioneel, voor de factuur)</span><input name="organisatie_naam" maxlength="160"></label>
        <label class="veld"><span class="label">Btw-nummer</span><input name="btw_nummer" maxlength="20" class="mono" placeholder="BE0123456749"></label>
      </div>
      <div id="nr-centrale" class="verborgen">
        <label class="veld"><span class="label">Aantal plaatsen</span><input name="aantal_plaatsen" type="number" min="1" max="500" value="1" class="mono"></label>
        <p class="klein zacht">De persoon hieronder wordt beheerder van de onderneming.</p>
      </div>
      <div class="velden twee">
        <label class="veld"><span class="label">Voornaam</span><input name="voornaam" maxlength="80"></label>
        <label class="veld"><span class="label">Achternaam</span><input name="achternaam" maxlength="80"></label>
      </div>
      <label class="veld"><span class="label">E-mail</span><input name="email" type="email" required maxlength="254"></label>
      <label class="veld"><span class="label">Product</span>
        <select name="product_id" required>${lijst.map((p) => `<option value="${p.id}">${esc(p.naam)}</option>`).join("")}</select></label>
      <div class="velden twee">
        <label class="veld"><span class="label">Startdatum</span><input name="start_datum" type="date" value="${vandaag()}"></label>
        <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" maxlength="60" class="mono"></label>
      </div>`,
    knop: "Toekennen",
    bij: async (fd) => {
      await api("/api/beheer/rechten", { methode: "POST", data: fd })
      toast("Toegangsrecht toegekend")
      herlaad()
    },
  })
  $("#nr-type").addEventListener("change", (e) => {
    const org = e.target.value === "centrale"
    $("#nr-centrale").classList.toggle("verborgen", !org)
    $("#nr-bedrijf").textContent = org ? "Naam onderneming" : "Bedrijf (optioneel, voor de factuur)"
  })
}

acties.verlengAanvraag = ({ id, prijs, nr, max, tot }) =>
  dialoog({
    titel: "Verlenging registreren",
    inhoud: `<p>Verlenging <span class="mono">${nr}</span> van <span class="mono">${max}</span>: 1 maand extra voor <span class="mono">${prijs ? euro(prijs) : "—"}</span> excl. btw.</p>
      <p class="klein zacht">Dit maakt een aanvraag aan in Aanvragen. Factureer, en activeer na betaling. Aanvragen kan tot <span class="mono">${datum(tot)}</span>.</p>
      <label class="veld"><span class="label">Opmerking</span><input name="opmerking" maxlength="300"></label>`,
    knop: "Registreren",
    bij: async (fd) => {
      await api(`/api/beheer/rechten/${id}/verlenging`, { methode: "POST", data: fd })
      toast("Verlenging geregistreerd als aanvraag")
      herlaad()
    },
  })

async function toonUitnodiging(pad, wie) {
  try {
    const r = await api(pad, { methode: "POST" })
    dialoog({ titel: "Uitnodiging", inhoud: uitnodigingHtml(r.uitnodiging, wie) })
    koppelKopieer()
  } catch (err) {
    toast(err.message, true)
  }
}
acties.uitnodiging = ({ id, naam }) => toonUitnodiging(`/api/beheer/cursisten/${id}/uitnodiging`, naam)
acties.wisselRol = async ({ id, rol }) => {
  try {
    await api(`/api/beheer/cursisten/${id}/rol`, { methode: "POST", data: { rol } })
    toast("Rol gewijzigd")
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}
acties.locatieToevoegen = () =>
  dialoog({
    titel: `Locatie toevoegen · ${window._centrale.o.naam}`,
    inhoud: `<label class="veld"><span class="label">Naam</span><input name="naam" required maxlength="160"></label>
      <label class="veld"><span class="label">Adres</span><input name="adres" maxlength="300"></label>`,
    knop: "Toevoegen",
    bij: async (fd) => {
      await api(`/api/beheer/centrales/${window._centrale.o.id}/locatie`, { methode: "POST", data: fd })
      toast("Locatie toegevoegd")
      herlaad()
    },
  })

acties.openCentrale = ({ id }) => {
  centraleOpen = id
  kiesTab("centrales")
}
acties.terugCentrales = () => {
  centraleOpen = null
  herlaad()
}

acties.wijzigCentrale = () => {
  const o = window._centrale.o
  const v = (n, l, extra = "") => `<label class="veld"><span class="label">${l}</span><input name="${n}" value="${esc(o[n] || "")}" ${extra}></label>`
  dialoog({
    titel: "Gegevens onderneming",
    inhoud: `${v("naam", "Naam", 'required maxlength="160"')}
      <div class="velden twee">${v("btw_nummer", "Btw-nummer", 'class="mono" maxlength="20"')}${v("telefoon", "Telefoon", 'maxlength="40"')}</div>
      ${v("adres", "Adres", 'maxlength="300"')}
      <div class="velden twee">${v("contact_naam", "Contactpersoon", 'maxlength="160"')}${v("contact_email", "E-mail contact", 'type="email" maxlength="254"')}</div>
      <label class="veld"><span class="label">Opmerking (intern)</span><textarea name="opmerking" maxlength="1000">${esc(o.opmerking || "")}</textarea></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/beheer/centrales/${o.id}/wijzig`, { methode: "POST", data: fd })
      toast("Gegevens opgeslagen")
      herlaad()
    },
  })
}

function vrijeRechten(uitsluitenVoorPersoon) {
  const { rechten, personen } = window._centrale
  const persoon = personen.find((p) => p.id === uitsluitenVoorPersoon)
  const bezet = new Set((persoon?.plaatsen || []).map((p) => p.recht))
  return rechten.filter((r) => r.geldig && r.gebruikt < r.aantal_plaatsen && !bezet.has(r.id))
}

acties.persoonToevoegen = () => {
  const o = window._centrale.o
  const vrij = vrijeRechten(null)
  dialoog({
    titel: `Persoon toevoegen · ${o.naam}`,
    inhoud: `
      <div class="velden twee">
        <label class="veld"><span class="label">Voornaam</span><input name="voornaam" required maxlength="80"></label>
        <label class="veld"><span class="label">Achternaam</span><input name="achternaam" maxlength="80"></label>
      </div>
      <label class="veld"><span class="label">E-mail</span><input name="email" type="email" required maxlength="254"></label>
      ${window._centrale.locaties.length ? `<label class="veld"><span class="label">Locatie</span><select name="locatie_id"><option value="">${esc(o.naam)} (hoofdzetel)</option>
        ${window._centrale.locaties.map((l) => `<option value="${l.id}">${esc(l.naam)}</option>`).join("")}</select></label>` : ""}
      <label class="check"><input type="checkbox" name="verantwoordelijke"><span>Beheerder van de onderneming of locatie (maakt logins aan voor medewerkers en wijst opleidingen toe)</span></label>
      <label class="veld"><span class="label">Meteen een plaats toewijzen</span>
        <select name="recht_id"><option value="">Nee, later</option>
          ${vrij.map((r) => `<option value="${r.id}">${esc(r.product)} (${r.aantal_plaatsen - r.gebruikt} vrij)</option>`).join("")}
        </select></label>`,
    knop: "Toevoegen",
    bij: async (fd) => {
      const r = await api(`/api/beheer/centrales/${o.id}/cursist`, { methode: "POST", data: fd })
      herlaad()
      dialoog({ titel: "Persoon toegevoegd", inhoud: uitnodigingHtml(r.uitnodiging, fd.voornaam) })
      koppelKopieer()
      return false
    },
  })
}

acties.plaatsToewijzen = ({ id, naam }) => {
  const vrij = vrijeRechten(id)
  if (!vrij.length) return toast("Geen vrije plaatsen. Verhoog het aantal plaatsen of trek een plaats in.", true)
  dialoog({
    titel: `Plaats toewijzen · ${naam}`,
    inhoud: `<label class="veld"><span class="label">Toegangsrecht</span>
      <select name="recht_id">${vrij.map((r) => `<option value="${r.id}">${esc(r.product)} (${r.aantal_plaatsen - r.gebruikt} vrij)</option>`).join("")}</select></label>`,
    knop: "Toewijzen",
    bij: async (fd) => {
      await api("/api/beheer/plaatsen", { methode: "POST", data: { recht_id: fd.recht_id, gebruiker_id: id } })
      toast("Plaats toegewezen")
      herlaad()
    },
  })
}

acties.plaatsIntrekken = async ({ id }) => {
  if (!confirm("Plaats intrekken? De persoon verliest de toegang via deze plaats. De voortgang blijft bewaard.")) return
  try {
    await api(`/api/beheer/plaatsen/${id}/intrek`, { methode: "POST" })
    toast("Plaats ingetrokken")
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}

acties.plaatsenWijzigen = ({ id, aantal, gebruikt }) =>
  dialoog({
    titel: "Aantal plaatsen",
    inhoud: `<p class="klein">Nu <span class="mono">${gebruikt}</span> van <span class="mono">${aantal}</span> plaatsen in gebruik.</p>
      <div class="velden twee">
        <label class="veld"><span class="label">Nieuw aantal</span><input name="aantal_plaatsen" type="number" min="${gebruikt || 1}" max="500" value="${aantal}" class="mono" required></label>
        <label class="veld"><span class="label">Factuurnummer</span><input name="factuurnummer" maxlength="60" class="mono"></label>
      </div>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/beheer/rechten/${id}/plaatsen`, { methode: "POST", data: fd })
      toast("Aantal plaatsen gewijzigd")
      herlaad()
    },
  })

acties.cursistNaam = async ({ id, voornaam, achternaam }) => {
  const v = prompt("Naam corrigeren (enkel bij een tikfout; komt in het logboek). Voornaam:", voornaam || "")
  if (v === null || !v.trim()) return
  const a = prompt("Achternaam:", achternaam || "")
  if (a === null) return
  try {
    await api(`/api/beheer/cursisten/${id}/naam`, { methode: "POST", data: { voornaam: v.trim(), achternaam: a.trim() } })
    toast("Naam gecorrigeerd")
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}
acties.cursistActief = async ({ id, actief }) => {
  try {
    await api(`/api/beheer/cursisten/${id}/actief`, { methode: "POST", data: { actief: actief === "1" } })
    toast(actief === "1" ? "Persoon geactiveerd" : "Persoon gedeactiveerd")
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}

acties.wijzigProduct = ({ id }) => {
  const p = window._producten[id]
  dialoog({
    titel: "Product wijzigen",
    inhoud: `
      <p class="label">${esc(p.code)} · ${esc(typeTekst[p.type])} · ${esc(periodeTekst(p.periode, null).split(",")[0])}</p>
      <label class="veld"><span class="label">Naam</span><input name="naam" value="${esc(p.naam)}" required maxlength="160"></label>
      <div class="velden twee">
        <label class="veld"><span class="label">Prijs excl. btw (€)</span><input name="prijs_excl_btw" inputmode="decimal" class="mono" value="${p.prijs_excl_btw === null ? "" : esc(String(p.prijs_excl_btw).replace(".", ","))}" placeholder="bv. 149,00"></label>
        <label class="veld"><span class="label">Toegang (maanden)</span><input name="geldigheid_maanden" type="number" min="1" max="120" class="mono" value="${p.geldigheid_maanden ?? ""}" placeholder="leeg = onbeperkt"></label>
      </div>
      <label class="veld"><span class="label">Beschrijving</span><textarea name="beschrijving" maxlength="500">${esc(p.beschrijving || "")}</textarea></label>
      <label class="check"><input type="checkbox" name="actief" ${p.actief ? "checked" : ""}><span>Te koop in het inschrijfformulier</span></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/beheer/producten/${id}/wijzig`, { methode: "POST", data: { ...fd, actief: fd.actief === "on" } })
      productenCache = null
      toast("Product opgeslagen")
      herlaad()
    },
  })
}

// ---------- Versies ----------
acties.openVersie = ({ id }) => {
  versieOpen = id
  herlaad()
}
acties.terugVersies = () => {
  versieOpen = null
  herlaad()
}
acties.nieuweVersie = ({ id }) => {
  const m = window._modules[id]
  const jaar = new Date().getFullYear()
  dialoog({
    titel: `Nieuwe versie · ${m.code}`,
    inhoud: `<p class="klein">De nieuwe versie start als kopie van de actuele versie. Pas daarna lessen en vragen aan; het systeem toont wat nieuw, gewijzigd of weggevallen is.</p>
      <label class="veld"><span class="label">Naam van de versie</span><input name="label" required maxlength="30" class="mono" value="${jaar}.${(m.versies.length || 0) + 1}"></label>
      <label class="veld"><span class="label">Wijzigingsnota voor cursisten</span><textarea name="nota" maxlength="1000" placeholder="bv. Aangepast aan de nieuwe werfregels"></textarea></label>`,
    knop: "Aanmaken",
    bij: async (fd) => {
      const r = await api("/api/beheer/versies", { methode: "POST", data: { ...fd, module_id: id } })
      versieOpen = r.id
      toast("Nieuwe versie aangemaakt")
      herlaad()
    },
  })
}
acties.versieNota = () => {
  const v = window._versie.v
  dialoog({
    titel: "Wijzigingsnota",
    inhoud: `<p class="klein zacht">Cursisten zien deze nota bij "Wat is nieuw".</p>
      <label class="veld"><span class="label">Nota</span><textarea name="nota" maxlength="1000">${esc(v.wijzigingsnota || "")}</textarea></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api(`/api/beheer/versies/${v.id}/nota`, { methode: "POST", data: fd })
      herlaad()
    },
  })
}
acties.beoordeel = ({ i }) => {
  const d = window._versie.verschil[Number(i)]
  dialoog({
    titel: "Wijziging beoordelen",
    inhoud: `<p><strong>${esc(d.titel)}</strong> <span class="mono zacht klein">${esc(d.sleutel)}</span></p>
      <label class="check"><input type="radio" name="soort" value="inhoudelijk" ${d.soort === "inhoudelijk" ? "checked" : ""} required><span><strong>Inhoudelijk</strong>: andere leerstof, norm of procedure. Cursisten die dit al afrondden, moeten het opnieuw doen.</span></label>
      <label class="check"><input type="radio" name="soort" value="redactioneel" ${d.soort === "redactioneel" ? "checked" : ""}><span><strong>Redactioneel</strong>: schrijffout, beter beeld, verduidelijking. Afgerond blijft afgerond.</span></label>
      <label class="veld"><span class="label">Nota (zichtbaar in het wijzigingsoverzicht)</span><input name="nota" maxlength="500" value="${esc(d.nota || "")}"></label>`,
    knop: "Opslaan",
    bij: async (fd) => {
      await api("/api/beheer/versies/beoordeel", { methode: "POST", data: { ...fd, onderdeel: d.onderdeel, onderdeel_id: d.nieuw_id } })
      herlaad()
    },
  })
}
acties.proefToevoegen = async () => {
  const { centrales, personen } = await api("/api/beheer/keuzelijsten")
  dialoog({
    titel: "Toevoegen aan proefgroep",
    inhoud: `<label class="veld"><span class="label">Hele onderneming</span><select name="organisatie_id"><option value="">—</option>${centrales.map((c) => `<option value="${c.id}">${esc(c.naam)}</option>`).join("")}</select></label>
      <p class="klein zacht">of</p>
      <label class="veld"><span class="label">Eén persoon</span><select name="gebruiker_id"><option value="">—</option>${personen.map((p) => `<option value="${p.id}">${esc(p.naam)} · ${esc(p.email)}</option>`).join("")}</select></label>`,
    knop: "Toevoegen",
    bij: async (fd) => {
      await api(`/api/beheer/versies/${window._versie.v.id}/proefgroep`, { methode: "POST", data: fd })
      herlaad()
    },
  })
}
acties.proefWeg = async ({ id }) => {
  try {
    await api(`/api/beheer/proefgroep/${id}/verwijder`, { methode: "POST" })
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}
acties.publiceer = ({ status }) => {
  const v = window._versie.v
  dialoog({
    titel: status === "actueel" ? "Publiceren als actuele versie" : "Publiceren als proefversie",
    inhoud: status === "actueel"
      ? `<p>Versie <span class="mono">${esc(v.label)}</span> wordt de actuele versie van <strong>${esc(v.code)}</strong>. De vorige versie gaat naar het archief en kan niet meer gewijzigd worden.</p>
         <p class="klein">Cursisten met lopende toegang gaan mee. Afgeronde lessen die niet inhoudelijk wijzigden, blijven afgerond.</p>`
      : `<p>Versie <span class="mono">${esc(v.label)}</span> wordt zichtbaar voor de proefgroep. De anderen blijven op de actuele versie.</p>`,
    knop: "Publiceren",
    bij: async () => {
      const r = await api(`/api/beheer/versies/${v.id}/publiceer`, { methode: "POST", data: { status } })
      toast(`Gepubliceerd · ${r.overgezet} cursist${r.overgezet === 1 ? "" : "en"} overgezet`)
      herlaad()
    },
  })
}

// ---------- Beheerders ----------
acties.beheerderToevoegen = () =>
  dialoog({
    titel: "Beheerder toevoegen",
    inhoud: `<div class="velden twee">
        <label class="veld"><span class="label">Gebruikersnaam</span><input name="gebruikersnaam" required maxlength="40" class="mono"></label>
        <label class="veld"><span class="label">Rol</span><select name="rol"><option value="beheerder">beheerder</option><option value="superadmin">superadmin</option></select></label>
      </div>
      <div class="velden twee">
        <label class="veld"><span class="label">Voornaam</span><input name="voornaam" maxlength="80"></label>
        <label class="veld"><span class="label">Achternaam</span><input name="achternaam" maxlength="80"></label>
      </div>
      <label class="veld"><span class="label">E-mail</span><input name="email" type="email" required maxlength="254"></label>
      <label class="veld"><span class="label">Startwachtwoord (minstens 12 tekens)</span><input name="wachtwoord" type="text" minlength="12" required class="mono" autocomplete="off"></label>
      <p class="klein zacht">Een beheerder verwerkt aanvragen en beheert cursisten. Prijzen, instellingen en beheerders wijzigen kan enkel een superadmin.</p>`,
    knop: "Toevoegen",
    bij: async (fd) => {
      await api("/api/beheer/beheerders", { methode: "POST", data: fd })
      toast("Beheerder toegevoegd")
      herlaad()
    },
  })
acties.beheerderActief = async ({ id, actief }) => {
  try {
    await api(`/api/beheer/beheerders/${id}/actief`, { methode: "POST", data: { actief: actief === "1" } })
    herlaad()
  } catch (err) {
    toast(err.message, true)
  }
}

// ---------- Start ----------
window.addEventListener("hashchange", () => {
  const t = location.hash.slice(1)
  if (t && t !== huidigeTab && tabs[t]) {
    if (t === "centrales") centraleOpen = null
    if (t === "versies") versieOpen = null
    kiesTab(t)
  }
})
;(async () => {
  try {
    const s = await api("/api/sessie")
    if (!s.aangemeld) return location.replace("/aanmelden/?terug=/beheer/")
    if (s.gebruiker.rol !== "superadmin" && s.gebruiker.rol !== "beheerder") return location.replace(s.bestemming)
    ik = s.gebruiker
    $("#wie").textContent = `${ik.gebruikersnaam || ik.email} · ${ik.rol === "superadmin" ? "superadmin" : "beheerder"}`
    $("#app").classList.remove("verborgen") // tabs en inhoud pas tonen na een geldige sessie
    kiesTab(location.hash.slice(1) || "overzicht")
    vernieuwMeldteller()
  } catch {}
})()
