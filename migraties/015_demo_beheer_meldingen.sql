-- =====================================================================
-- 015 · Demo beheren, meldingen per mail, dagrapport en gratis demotoegang
-- =====================================================================
-- Gevraagd 8 december 2026:
--  1. Beheer → Demo: een lijn verwijderen of de demotoegang deactiveren (en weer activeren).
--  2. Mail naar Betosoft bij elke nieuwe demo-aanvraag en elke nieuwe aanvraag (inschrijving, bestelling, verlenging),
--     en elke ochtend een rapport over het gebruik. Ontvangers en aan/uit in Beheer → Instellingen.
--  3. Inschrijfformulier: vinkje "gratis demotoegang". Na goedkeuring krijgt de persoon de volledige cursus, zonder kosten,
--     standaard 7 dagen (instelling demo_dagen). Daarna vraagt hij via een link "nog 7 dagen" aan; Betosoft keurt goed.
--     Een demotoegang heeft een eigen einddatum en hangt niet af van de toegang tot het platform (platform_vereist = false).

-- 1 · Demo-bezoekers deactiveren
ALTER TABLE demo_bezoekers ADD COLUMN IF NOT EXISTS gedeactiveerd_op timestamptz;

-- 3 · Gratis demotoegang
ALTER TABLE aanvragen ADD COLUMN IF NOT EXISTS demo boolean NOT NULL DEFAULT false;
ALTER TABLE toegangsrechten ADD COLUMN IF NOT EXISTS demo boolean NOT NULL DEFAULT false;
ALTER TABLE aanvragen ADD COLUMN IF NOT EXISTS taal text;   -- 'fr' vanuit het Franse formulier (mails in die taal)

-- 2 en 3 · Instellingen
INSERT INTO instellingen (sleutel, waarde, omschrijving) VALUES
  ('demo_dagen', '7', 'Gratis demotoegang: aantal dagen, ook voor elke hernieuwing'),
  ('melding_email', '""', 'Ontvangers van meldingen en dagrapport (komma tussen adressen); leeg = de superadmins'),
  ('melding_demo', 'true', 'Mail bij elke nieuwe demo-aanvraag'),
  ('melding_aanvraag', 'true', 'Mail bij elke nieuwe aanvraag (inschrijving, demotoegang, bestelling, verlenging)'),
  ('dagrapport', 'true', 'Elke ochtend een rapport over het gebruik')
ON CONFLICT (sleutel) DO NOTHING;

-- Een aanvraag met demo = true activeren: nieuw recht met een einddatum na demo_dagen, of (verlenging) opnieuw demo_dagen vanaf vandaag.
CREATE OR REPLACE FUNCTION activeer_demo(p_aanvraag uuid, p_start date DEFAULT current_date) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE a aanvragen%ROWTYPE; v_recht uuid; v_dagen int := COALESCE(instelling_getal('demo_dagen')::int, 7);
BEGIN
  SELECT * INTO a FROM aanvragen WHERE id = p_aanvraag FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aanvraag niet gevonden'; END IF;
  IF NOT a.demo THEN RAISE EXCEPTION 'Dit is geen aanvraag voor demotoegang'; END IF;
  IF a.status NOT IN ('nieuw','gefactureerd') THEN RAISE EXCEPTION 'Aanvraag is al %', a.status; END IF;
  IF a.type::text = 'verlenging' THEN
    IF a.toegangsrecht_id IS NULL THEN RAISE EXCEPTION 'Hernieuwing zonder demotoegang'; END IF;
    PERFORM verleng_recht(a.toegangsrecht_id, NULL, GREATEST(current_date, p_start) + v_dagen - 1, NULL, 'demotoegang hernieuwd');
    UPDATE aanvragen SET status = 'geactiveerd', verwerkt_op = now() WHERE id = a.id;
    RETURN a.toegangsrecht_id;
  END IF;
  v_recht := activeer_aanvraag(p_aanvraag, NULL, p_start);
  UPDATE toegangsrechten SET demo = true, platform_vereist = false, eind_datum = p_start + v_dagen - 1 WHERE id = v_recht;
  RETURN v_recht;
END $$;

-- De persoon zelf vraagt "nog demo_dagen dagen" aan. Eén open hernieuwing per demotoegang.
CREATE OR REPLACE FUNCTION vraag_demo_verlenging(p_recht uuid, p_gebruiker uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r toegangsrechten%ROWTYPE; v_id uuid; v_dagen int := COALESCE(instelling_getal('demo_dagen')::int, 7);
BEGIN
  SELECT * INTO r FROM toegangsrechten WHERE id = p_recht AND demo AND gebruiker_id = p_gebruiker FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Geen demotoegang gevonden'; END IF;
  IF r.status = 'ingetrokken' THEN RAISE EXCEPTION 'Deze demotoegang is stopgezet'; END IF;
  SELECT id INTO v_id FROM aanvragen WHERE toegangsrecht_id = r.id AND demo AND status IN ('nieuw','gefactureerd');
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  INSERT INTO aanvragen (type, email, voornaam, achternaam, telefoon, organisatie_naam, product_id, aantal_plaatsen, toegangsrecht_id,
                         bedrag_excl_btw, opmerking, gebruiker_id, demo)
  SELECT 'verlenging', g.email, g.voornaam, g.achternaam, oa.telefoon, oa.organisatie_naam, r.product_id, 1, r.id,
         0, 'Demotoegang: nog ' || v_dagen || ' dagen gevraagd', g.id, true
  FROM gebruikers g LEFT JOIN aanvragen oa ON oa.id = r.aanvraag_id
  WHERE g.id = p_gebruiker
  RETURNING id INTO v_id;
  PERFORM log_actie('demo_hernieuwing_gevraagd', 'aanvraag', v_id, jsonb_build_object('recht', r.id));
  RETURN v_id;
END $$;
