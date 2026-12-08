import type { Config } from "@netlify/functions"
import { meldVerlopenDemo, stuurDagrapport } from "../lib/melding.mts"

/**
 * Geplande functie (migratie 015): elke ochtend om 6.00 UTC (7.00 in de winter, 8.00 in de zomer in België)
 *  - het dagrapport over de laatste 24 uur naar Betosoft (Beheer → Instellingen: dagrapport aan/uit, ontvangers);
 *  - een mail aan wie zijn gratis demotoegang gisteren zag aflopen, met de link om nog dagen aan te vragen.
 * Met de hand: Beheer → Instellingen → "Rapport nu sturen".
 */
export default async () => {
  try {
    const n = await meldVerlopenDemo()
    const r = await stuurDagrapport()
    console.log("Dagrapport", r.verstuurd, "van", r.aan.length, "· verlopen demotoegang gemeld:", n)
  } catch (err) {
    console.error("Dagrapport mislukt", err)
  }
}

// Frankfurt, zoals de andere functies: dicht bij de databank en in de EU
export const config: Config = { schedule: "0 6 * * *", region: "fra" }
