const form = document.getElementById("form")
const productSel = document.getElementById("product")
const prijsEl = document.getElementById("prijs")
const melding = document.getElementById("melding")
let producten = []
let demoDagen = 7

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
const euro = (n) => new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR" }).format(Number(n))
const periode = (p) =>
  p.periode === "maand" ? "per maand" : p.periode === "jaar" ? "minimum één jaar, verlengt per jaar" : p.geldigheid_maanden ? `eenmalig, ${p.geldigheid_maanden} maanden toegang` : "eenmalig, open zolang je toegang tot het platform loopt"

async function laadProducten() {
  try {
    const res = await fetch("/api/producten")
    const d = await res.json()
    producten = d.producten || []
    if (d.regels?.demo_dagen) demoDagen = d.regels.demo_dagen
  } catch {
    producten = []
  }
  const groepen = [
    ["abonnement", "Toegang tot het platform"],
    ["traject", "Volledig traject"],
    ["module", "Losse module"],
  ]
  productSel.innerHTML =
    `<option value="">Maak een keuze</option>` +
    groepen
      .map(([t, label]) => {
        const lijst = producten.filter((p) => p.type === t)
        return lijst.length ? `<optgroup label="${esc(label)}">${lijst.map((p) => `<option value="${p.id}">${esc(p.naam)}</option>`).join("")}</optgroup>` : ""
      })
      .join("")
  const vooraf = new URLSearchParams(location.search).get("product")
  if (vooraf) {
    const p = producten.find((x) => x.code === vooraf)
    if (p) productSel.value = p.id
  }
  document.querySelectorAll(".demodagen").forEach((el) => (el.textContent = demoDagen))
  typeWissel()
}

// Gratis demotoegang (vinkje): enkel als persoon, zonder factuur en zonder prijs; enkel cursussen, geen abonnement.
const isDemo = () => form.demo.checked
const isOnderneming = () => !isDemo() && form.type.value === "onderneming"

function toonPrijs() {
  const p = producten.find((x) => x.id === productSel.value)
  const onderneming = isOnderneming()
  const n = Math.max(1, Number(form.aantal_plaatsen.value) || 1)
  if (!p) return (prijsEl.textContent = "")
  if (isDemo()) return (prijsEl.textContent = `Gratis · ${demoDagen} dagen toegang tot de volledige cursus, zonder kosten. Na goedkeuring krijg je een mail.`)
  if (p.prijs_excl_btw === null) return (prijsEl.textContent = `Prijs op aanvraag · ${periode(p)}`)
  const tot = onderneming ? ` · ${n} plaatsen: ${euro(p.prijs_excl_btw * n)} excl. btw` : ""
  prijsEl.textContent = `${euro(p.prijs_excl_btw)} excl. btw ${onderneming ? "per plaats " : ""}· ${periode(p)}${tot}`
  if (p.periode === "jaar") prijsEl.textContent = `${euro(p.prijs_excl_btw / 12)} per maand excl. btw ${onderneming ? "per plaats " : ""}· ${euro(p.prijs_excl_btw)} per jaar · ${periode(p)}${tot}`
  if (p.beschrijving && p.periode !== "jaar") prijsEl.textContent += ` · ${p.beschrijving}`
  // bij een cursus komt de toegang tot het platform erbij
  const pf = producten.find((x) => x.code === "ABO-PLATFORM" && x.prijs_excl_btw !== null)
  if (pf && p.type !== "abonnement")
    prijsEl.textContent += `. Daarbij komt de toegang tot het platform: ${euro(pf.prijs_excl_btw / 12)} per maand ${onderneming ? "per plaats" : "per persoon"}, minimum één jaar (${euro(pf.prijs_excl_btw)} per jaar), tenzij je die al hebt.`
}

// Bedrijfsgegevens: verplicht voor een onderneming, optioneel (vinkje) voor een persoon.
// Een uitgeschakelde fieldset gaat niet mee in het formulier.
function toonBedrijf() {
  const zichtbaar = isOnderneming() || (!isDemo() && form.factuur_bedrijf.checked)
  const blok = document.getElementById("bedrijfblok")
  blok.classList.toggle("verborgen", !zichtbaar)
  blok.disabled = !zichtbaar
}

function typeWissel() {
  const onderneming = isOnderneming()
  const contact = document.getElementById("sec-contact")
  const facturatie = document.getElementById("sec-facturatie")
  const opleiding = document.getElementById("sec-opleiding")
  // Onderneming: eerst de onderneming, dan de contactpersoon. Persoon: eerst jezelf, dan de facturatie.
  if (onderneming) opleiding.before(facturatie, contact)
  else opleiding.before(contact, facturatie)
  form.querySelectorAll("section .nr").forEach((el, i) => (el.textContent = String(i + 2).padStart(2, "0")))

  document.getElementById("titel-contact").textContent = onderneming ? "Contactpersoon en beheerder" : "Jouw gegevens"
  document.getElementById("titel-facturatie").textContent = onderneming ? "Onderneming en facturatie" : "Facturatie"
  document.getElementById("label-bedrijf").textContent = onderneming ? "Naam onderneming" : "Naam bedrijf"
  document.getElementById("beheerinfo").classList.toggle("verborgen", !onderneming)
  document.getElementById("bedrijfkeuze").classList.toggle("verborgen", onderneming)
  document.getElementById("plaatsenblok").classList.toggle("verborgen", !onderneming)
  const demo = isDemo()
  form.querySelector(".keuze").classList.toggle("verborgen", demo)
  facturatie.classList.toggle("verborgen", demo)
  document.getElementById("demoorg").classList.toggle("verborgen", !demo)
  document.getElementById("verstuur").textContent = demo ? "Demotoegang aanvragen" : "Aanvraag versturen"
  productSel.querySelectorAll("option").forEach((o) => {
    const p = producten.find((x) => x.id === o.value)
    o.disabled = demo && p?.type === "abonnement"
  })
  if (demo && producten.find((x) => x.id === productSel.value)?.type === "abonnement") productSel.value = ""
  if (demo) form.querySelectorAll("section:not(.verborgen) .nr").forEach((el, i) => (el.textContent = String(i + 2).padStart(2, "0")))
  toonBedrijf()
  toonPrijs()
}

form.addEventListener("change", (e) => {
  if (e.target.name === "type" || e.target.name === "demo") typeWissel()
  if (e.target.name === "factuur_bedrijf") {
    toonBedrijf()
    if (form.factuur_bedrijf.checked) form.organisatie_naam.focus()
  }
  if (e.target.name === "product_id") toonPrijs()
})
form.aantal_plaatsen.addEventListener("input", toonPrijs)
form.btw_nummer.addEventListener("blur", () => {
  // Spaties en punten weg, hoofdletters; een Belgisch nummer zonder landcode krijgt BE.
  const v = form.btw_nummer.value.replace(/[\s.\-]/g, "").toUpperCase()
  form.btw_nummer.value = /^[01]\d{9}$/.test(v) ? `BE${v}` : v
})

// Vanaf de startpagina: /aanvragen/?type=onderneming opent meteen de keuze voor een onderneming (oude links: ?type=centrale).
if (["onderneming", "centrale"].includes(new URLSearchParams(location.search).get("type"))) {
  form.type.value = "onderneming"
}
if (new URLSearchParams(location.search).get("demo") === "1") form.demo.checked = true
typeWissel()

form.addEventListener("submit", async (e) => {
  e.preventDefault()
  melding.classList.add("verborgen")
  const fd = Object.fromEntries(new FormData(form))
  fd.akkoord = form.akkoord.checked
  fd.factuur_bedrijf = form.factuur_bedrijf.checked
  fd.demo = isDemo()
  const knop = document.getElementById("verstuur")
  knop.disabled = true
  try {
    const res = await fetch("/api/aanvraag", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(fd),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.fout || "Versturen lukte niet. Probeer later opnieuw.")
    if (fd.demo) {
      document.getElementById("bedankt").querySelector("h2").textContent = "Demotoegang aangevraagd"
      document.getElementById("bedankt-tekst").textContent = `Bedankt. We bekijken je aanvraag zo snel mogelijk. Na goedkeuring krijg je een mail om je wachtwoord te kiezen; daarna heb je ${demoDagen} dagen toegang tot de volledige cursus, zonder kosten.`
    } else if (fd.type === "onderneming")
      document.getElementById("bedankt-tekst").textContent =
        "Bedankt. We bezorgen zo snel mogelijk de factuur. Na betaling krijgt de contactpersoon per e-mail toegang als beheerder en maakt dan zelf de logins aan voor de medewerkers."
    form.classList.add("verborgen")
    document.getElementById("bedankt").classList.remove("verborgen")
    window.scrollTo({ top: 0, behavior: "smooth" })
  } catch (err) {
    melding.textContent = err.message
    melding.classList.add("fout")
    melding.classList.remove("verborgen")
  } finally {
    knop.disabled = false
  }
})

laadProducten()
