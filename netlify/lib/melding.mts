import { db, EMAIL } from "./db.mts"
import { verstuur } from "./mail.mts"

/**
 * Meldingen naar Betosoft per mail (migratie 015): bij een nieuwe demo-aanvraag, een nieuwe aanvraag en elke ochtend
 * een rapport over het gebruik. Ontvangers en aan/uit staan in Beheer → Instellingen (melding_email, melding_demo,
 * melding_aanvraag, dagrapport). Zonder ontvangers gaat de mail naar de actieve superadmins.
 * Een melding mag een aanvraag nooit laten mislukken: fouten komen enkel in het log.
 */

export const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

type Soort = "demo" | "aanvraag" | "dagrapport"
const SLEUTEL: Record<Soort, string> = { demo: "melding_demo", aanvraag: "melding_aanvraag", dagrapport: "dagrapport" }

/** Ontvangers, of [] als deze soort melding uit staat. */
export async function ontvangers(soort: Soort): Promise<string[]> {
  const rijen = await db()`SELECT sleutel, waarde FROM instellingen WHERE sleutel IN ('melding_email', ${SLEUTEL[soort]})`
  const w = Object.fromEntries(rijen.map((r: any) => [r.sleutel, r.waarde]))
  if (w[SLEUTEL[soort]] === false) return []
  const lijst = String(w.melding_email ?? "").split(/[,;\s]+/).map((e) => e.trim()).filter((e) => EMAIL.test(e))
  if (lijst.length) return lijst
  const sup = await db()`SELECT email::text AS email FROM gebruikers WHERE rol = 'superadmin' AND actief AND email IS NOT NULL`
  return sup.map((r: any) => r.email)
}

export const basisUrl = (req?: Request) => Netlify.env.get("URL") || (req ? new URL(req.url).origin : "https://betosoft-academy.netlify.app")

const kader = (titel: string, inhoud: string, link: string, knop: string) => `<div style="font:15px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#1d2a30;max-width:640px">
  <p style="color:#4e5f66;font-size:13px;margin:0 0 4px">Betosoft Academy</p>
  <h2 style="margin:0 0 12px;font-size:20px">${esc(titel)}</h2>
  ${inhoud}
  <p style="margin-top:20px"><a href="${link}" style="display:inline-block;background:#B25C31;color:#fff;padding:10px 16px;border-radius:4px;text-decoration:none;font-weight:600">${esc(knop)}</a></p>
</div>`

const tabel = (rijen: [string, string][]) =>
  `<table style="border-collapse:collapse;font-size:14px">${rijen
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;color:#4e5f66;vertical-align:top">${esc(k)}</td><td style="padding:3px 0">${v}</td></tr>`)
    .join("")}</table>`

/** Mail naar Betosoft; geeft nooit een fout terug. */
export async function meldBeheer(soort: "demo" | "aanvraag", m: { onderwerp: string; titel: string; velden: [string, string][]; link: string; knop: string }) {
  try {
    const aan = await ontvangers(soort)
    for (const naar of aan) {
      const r = await verstuur({
        naar,
        onderwerp: m.onderwerp,
        html: kader(m.titel, tabel(m.velden), m.link, m.knop),
        tekst: `${m.titel}\n\n${m.velden.filter(([, v]) => v).map(([k, v]) => `${k}: ${v.replace(/<[^>]+>/g, "")}`).join("\n")}\n\n${m.link}`,
      })
      if (!r.ok) console.error("Melding niet verstuurd", soort, r.fout ?? "mail niet ingesteld")
    }
  } catch (err) {
    console.error("Melding mislukt", soort, err)
  }
}

/** Melding bij een nieuwe aanvraag, op basis van het id (inschrijving, demotoegang, bestelling, verlenging). */
export async function meldAanvraag(id: string, req?: Request) {
  try {
    const [a] = await db()`
      SELECT a.type::text AS type, a.demo, a.voornaam, a.achternaam, a.email::text AS email, a.telefoon, a.organisatie_naam, a.btw_nummer,
             a.aantal_plaatsen, a.opmerking, a.bedrag_excl_btw, p.naam AS product
      FROM aanvragen a LEFT JOIN producten p ON p.id = a.product_id WHERE a.id = ${id}`
    if (!a) return
    const naam = [a.voornaam, a.achternaam].filter(Boolean).join(" ")
    const soort = a.demo
      ? a.type === "verlenging" ? "Demotoegang: nog dagen gevraagd" : "Gratis demotoegang gevraagd"
      : a.type === "verlenging" ? "Verlenging aangevraagd" : a.type === "centrale" ? "Inschrijving van een onderneming" : "Inschrijving van een persoon"
    const bedrag = a.demo ? "gratis" : a.bedrag_excl_btw === null ? "geen prijs" : `${Number(a.bedrag_excl_btw).toLocaleString("nl-BE", { minimumFractionDigits: 2 })} € excl. btw`
    await meldBeheer("aanvraag", {
      onderwerp: `${soort}: ${a.organisatie_naam && a.type === "centrale" ? a.organisatie_naam : naam || a.email}`,
      titel: soort,
      velden: [
        ["Naam", esc(naam)],
        ["E-mail", esc(a.email)],
        ["Telefoon", esc(a.telefoon)],
        ["Onderneming", esc([a.organisatie_naam, a.btw_nummer].filter(Boolean).join(" · "))],
        ["Opleiding", esc(a.product) + (a.aantal_plaatsen > 1 ? ` · ${a.aantal_plaatsen} plaatsen` : "")],
        ["Bedrag", esc(bedrag)],
        ["Opmerking", esc(a.opmerking)],
      ],
      link: `${basisUrl(req)}/beheer/#aanvragen`,
      knop: "Naar de aanvragen",
    })
  } catch (err) {
    console.error("Melding aanvraag mislukt", err)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Dagrapport
// ---------------------------------------------------------------------------------------------------------------

const tijd = (d: string | Date | null) =>
  d ? new Date(d).toLocaleString("nl-BE", { timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""
const dag = (d: string | null) => (d ? d.split("-").reverse().join(".") : "")

function lijst(kop: string, rijen: string[], leeg: string) {
  return `<h3 style="font-size:16px;margin:20px 0 6px">${esc(kop)}</h3>${
    rijen.length ? `<ul style="margin:0;padding-left:18px">${rijen.map((r) => `<li>${r}</li>`).join("")}</ul>` : `<p style="color:#4e5f66;margin:0">${esc(leeg)}</p>`
  }`
}

/** Stelt het rapport over de laatste 24 uur samen. */
export async function maakDagrapport() {
  const sql = db()
  const [demoNieuw, demoBezocht, aanvragen, open, aangemeld, actief, attesten, meldingen, demotoegang, [cursisten]] = await Promise.all([
    sql`SELECT naam, email::text AS email, onderneming, cursus, taal, bevestigd_op, aangevraagd_op FROM demo_bezoekers
        WHERE aangevraagd_op > now() - interval '24 hours' ORDER BY aangevraagd_op`,
    sql`SELECT naam, onderneming, cursussen_bekeken, bezoeken, laatst_bezocht_op FROM demo_bezoekers
        WHERE laatst_bezocht_op > now() - interval '24 hours' AND gedeactiveerd_op IS NULL ORDER BY laatst_bezocht_op DESC`,
    sql`SELECT a.type::text AS type, a.demo, a.voornaam, a.achternaam, a.organisatie_naam, a.ingediend_op, p.naam AS product
        FROM aanvragen a LEFT JOIN producten p ON p.id = a.product_id WHERE a.ingediend_op > now() - interval '24 hours' ORDER BY a.ingediend_op`,
    sql`SELECT count(*)::int AS n FROM aanvragen WHERE status IN ('nieuw','gefactureerd')`,
    sql`SELECT g.voornaam, g.achternaam, g.email::text AS email, g.rol::text AS rol, o.naam AS bedrijf FROM gebruikers g
        LEFT JOIN organisaties o ON o.id = g.organisatie_id
        WHERE g.laatst_aangemeld_op > now() - interval '24 hours' ORDER BY g.laatst_aangemeld_op DESC`,
    sql`SELECT cg.cursus, count(DISTINCT cg.gebruiker_id)::int AS personen,
               string_agg(DISTINCT coalesce(nullif(concat_ws(' ', g.voornaam, g.achternaam), ''), g.email::text), ', ') AS wie
        FROM cursus_gegevens cg JOIN gebruikers g ON g.id = cg.gebruiker_id
        WHERE cg.bijgewerkt_op > now() - interval '24 hours' AND g.rol IN ('cursist','centrale_verantwoordelijke')
        GROUP BY cg.cursus ORDER BY personen DESC`,
    sql`SELECT naam, cursus_titel, nummer FROM attesten WHERE uitgereikt_op > now() - interval '24 hours' ORDER BY uitgereikt_op`,
    sql`SELECT titel, ernst, naam FROM meldingen WHERE aangemaakt_op > now() - interval '24 hours' ORDER BY aangemaakt_op`,
    sql`SELECT coalesce(nullif(concat_ws(' ', g.voornaam, g.achternaam), ''), g.email::text) AS wie, p.naam AS product, tr.eind_datum::text AS eind,
               tr.eind_datum >= current_date AS loopt
        FROM toegangsrechten tr JOIN gebruikers g ON g.id = tr.gebruiker_id JOIN producten p ON p.id = tr.product_id
        WHERE tr.demo AND tr.status = 'actief' AND tr.eind_datum >= current_date - 1 ORDER BY tr.eind_datum`,
    sql`SELECT count(DISTINCT cg.gebruiker_id)::int AS n FROM cursus_gegevens cg JOIN gebruikers g ON g.id = cg.gebruiker_id
        WHERE cg.bijgewerkt_op > now() - interval '24 hours' AND g.rol IN ('cursist','centrale_verantwoordelijke')`,
  ])
  const naam = (r: any) => esc([r.voornaam, r.achternaam].filter(Boolean).join(" ") || r.email)
  const datumTekst = new Date().toLocaleDateString("nl-BE", { timeZone: "Europe/Brussels", weekday: "long", day: "numeric", month: "long", year: "numeric" })

  const kerncijfers: [string, string][] = [
    ["Nieuwe demo-aanvragen", String(demoNieuw.length)],
    ["Demo-bezoekers actief", String(demoBezocht.length)],
    ["Nieuwe aanvragen", String(aanvragen.length)],
    ["Open aanvragen in totaal", String(open[0].n)],
    ["Aangemeld op het platform", String(aangemeld.length)],
    ["Actief in een cursus", String(cursisten.n)],
    ["Attesten uitgereikt", String(attesten.length)],
    ["Meldingen (fouten, opmerkingen)", String(meldingen.length)],
  ]
  const inhoud = `<p style="margin:0 0 12px;color:#4e5f66">Laatste 24 uur, tot ${esc(datumTekst)}.</p>${tabel(kerncijfers)}
    ${lijst("Demo-aanvragen", demoNieuw.map((r: any) => `${esc(r.naam)}${r.onderneming ? ` (${esc(r.onderneming)})` : ""} · ${esc(r.cursus)}${r.taal === "fr" ? " FR" : ""} · ${tijd(r.aangevraagd_op)} · ${r.bevestigd_op ? "geopend" : "nog niet geopend"}`), "Geen nieuwe demo-aanvragen.")}
    ${lijst("Demo bekeken", demoBezocht.map((r: any) => `${esc(r.naam)}${r.onderneming ? ` (${esc(r.onderneming)})` : ""} · ${esc((r.cursussen_bekeken || []).join(", "))} · laatst ${tijd(r.laatst_bezocht_op)} · ${r.bezoeken} bezoeken in totaal`), "Niemand bekeek een demo.")}
    ${lijst("Aanvragen", aanvragen.map((r: any) => `${r.demo ? (r.type === "verlenging" ? "demotoegang hernieuwen" : "gratis demotoegang") : r.type === "verlenging" ? "verlenging" : r.type === "centrale" ? "onderneming" : "persoon"}: ${r.type === "centrale" && r.organisatie_naam ? esc(r.organisatie_naam) : naam(r)} · ${esc(r.product)} · ${tijd(r.ingediend_op)}`), "Geen nieuwe aanvragen.")}
    ${lijst("Gratis demotoegang", demotoegang.map((r: any) => `${esc(r.wie)} · ${esc(r.product)} · ${r.loopt ? `loopt tot ${dag(r.eind)}` : `verlopen op ${dag(r.eind)}`}`), "Geen lopende demotoegang.")}
    ${lijst("Aangemeld", aangemeld.map((r: any) => `${naam(r)}${r.bedrijf ? ` (${esc(r.bedrijf)})` : ""}${["beheerder", "superadmin"].includes(r.rol) ? " · beheer" : ""}`), "Niemand meldde zich aan.")}
    ${lijst("Actief in de cursussen", actief.map((r: any) => `${esc(r.cursus)}: ${r.personen} ${r.personen === 1 ? "persoon" : "personen"} (${esc(r.wie)})`), "Geen voortgang in de cursussen.")}
    ${attesten.length ? lijst("Attesten", attesten.map((r: any) => `${esc(r.naam)} · ${esc(r.cursus_titel)} · ${esc(r.nummer)}`), "") : ""}
    ${meldingen.length ? lijst("Meldingen", meldingen.map((r: any) => `${esc(r.titel)} · ${esc(r.ernst)}${r.naam ? ` · ${esc(r.naam)}` : ""}`), "") : ""}`
  const kort = `${demoNieuw.length} demo-aanvragen, ${aanvragen.length} aanvragen, ${aangemeld.length} aangemeld`
  return { onderwerp: `Dagrapport Betosoft Academy · ${kort}`, inhoud, kerncijfers }
}

/** Stuurt het dagrapport. Met forceer = true ook als het dagrapport in de instellingen uit staat (knop in Beheer). */
export async function stuurDagrapport(opties: { forceer?: boolean; naar?: string[] } = {}) {
  let aan = opties.naar ?? (await ontvangers("dagrapport"))
  if (!aan.length && opties.forceer) {
    const sup = await db()`SELECT email::text AS email FROM gebruikers WHERE rol = 'superadmin' AND actief AND email IS NOT NULL`
    aan = sup.map((r: any) => r.email)
  }
  if (!aan.length) return { verstuurd: 0, aan }
  const r = await maakDagrapport()
  const html = kader("Gebruik van de academy", r.inhoud, `${basisUrl()}/beheer/`, "Naar beheer")
  const tekst = `Dagrapport Betosoft Academy\n\n${r.kerncijfers.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${basisUrl()}/beheer/`
  let verstuurd = 0
  for (const naar of aan) {
    const m = await verstuur({ naar, onderwerp: r.onderwerp, html, tekst })
    if (m.ok) verstuurd++
    else console.error("Dagrapport niet verstuurd", m.fout ?? "mail niet ingesteld")
  }
  return { verstuurd, aan }
}

/** Mail aan wie zijn demotoegang gisteren zag aflopen: met de link om nog dagen aan te vragen. Eén keer per demotoegang. */
export async function meldVerlopenDemo() {
  const rijen = await db()`
    SELECT tr.id, g.email::text AS email, g.voornaam, p.naam AS product, coalesce(oa.taal, g.taal) AS taal
    FROM toegangsrechten tr JOIN gebruikers g ON g.id = tr.gebruiker_id JOIN producten p ON p.id = tr.product_id
    LEFT JOIN aanvragen oa ON oa.id = tr.aanvraag_id
    WHERE tr.demo AND tr.status = 'actief' AND tr.eind_datum = current_date - 1 AND g.actief
      AND NOT EXISTS (SELECT 1 FROM aanvragen a WHERE a.toegangsrecht_id = tr.id AND a.demo AND a.status IN ('nieuw','gefactureerd'))`
  const [d] = await db()`SELECT COALESCE(instelling_getal('demo_dagen')::int, 7) AS dagen`
  for (const r of rijen as any[]) {
    const fr = r.taal === "fr"
    const link = `${basisUrl()}/leren/#demotoegang`
    await verstuur({
      naar: r.email,
      onderwerp: fr ? `Votre accès démo à ${r.product} a expiré` : `Je demotoegang tot ${r.product} is afgelopen`,
      html: kader(
        fr ? "Accès démo expiré" : "Demotoegang afgelopen",
        fr
          ? `<p>Bonjour ${esc(r.voornaam || "")},</p><p>Votre accès gratuit à <strong>${esc(r.product)}</strong> a expiré hier. Votre progression reste enregistrée. Vous voulez continuer ? Demandez ${d.dagen} jours supplémentaires.</p>`
          : `<p>Hallo ${esc(r.voornaam || "")},</p><p>Je gratis toegang tot <strong>${esc(r.product)}</strong> liep gisteren af. Je voortgang blijft bewaard. Wil je verder? Vraag nog ${d.dagen} dagen aan.</p>`,
        link,
        fr ? `Demander ${d.dagen} jours de plus` : `Nog ${d.dagen} dagen aanvragen`,
      ),
      tekst: fr
        ? `Votre accès gratuit à ${r.product} a expiré hier. Demandez ${d.dagen} jours supplémentaires : ${link}`
        : `Je gratis toegang tot ${r.product} liep gisteren af. Vraag nog ${d.dagen} dagen aan: ${link}`,
    })
  }
  return rijen.length
}
