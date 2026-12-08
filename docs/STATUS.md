# Status

Updated 2026-12-07. Read this first when starting a new session, then `CLAUDE.md` and `docs/polarity-reference.md`.

## Where we are

Live site: https://garowetz.github.io/polaritytrace/ (branch `main`). Work happens on `dev`; `main` is updated only when the owner says "publish". Last publish: 2026-12-08 (PRs 8 to 10: theme and fibre type remembered in the browser, saved pictures and PDFs named after the link's parts, Last used section in the End picker). Before that: 2026-12-07 (PRs 1 to 7 via `integration/dec7`: one optic list grouped by speed, Singlemode / Multimode switch, parts audit and 800G DR8 pinout, 8F distribution module = U1 8F VERIFIED, connector 1 on the left of every module, SR4 breakout with standard A-to-B cords, optic Tx/Rx tags, Parts list link out of the footer).

| Step | What | State |
|---|---|---|
| 1 | Plan | Done |
| 2 | Polarity engine, component data, tests | Done |
| 3 | Link canvas with light animation | Done |
| 4 | Pickers, verdict panel with fixes | Done |
| 5 | Link saved in the URL, visual rounds, PDF export | Done |
| 6 | Polish: animation, mobile, accessibility | Later |

## What the site does today

- **Build the link:** End A, the MPO cable and End B are picked independently. Each end is a module (with front polish, patch cords and what it plugs into), an MPO optic, or an MPO adapter panel with an MPO patch cord to an MPO optic (TIA parallel Methods A, B and C; key-up/key-up is greyed out on APC). Behind a panel the cord can plug into a generic MPO equipment port (`generic-mpo-*`, sized to the cord) to show every fibre as a channel. An Examples menu holds the presets, including the "common mistake" ones.
- **Fibre type (added 2026-12-07):** a Singlemode / Multimode switch sits above the End A, MPO cable and End B cards and sets the whole link (it moved out of the cable card). The optic lists in the pickers only show optics of that type; generic ports show in both. Switching swaps any optic of the other type for its counterpart (10G LR ↔ 10G SR, PSM4 ↔ SR4, DR4 ↔ SR4, DR8 ↔ SR8) or a generic port when there is none; an SR10 plugged straight into the cable has no singlemode counterpart and stays, with the check saying why. Modules, cables and cords are not fibre-specific in the data, so they are not filtered.
- **Picker cards:** each part opens a card of picture tiles; tapping a part in the drawing opens its card. The module picker shows the fibre count as a bold badge and groups modules: Most used (Type A, U1, U1 8F), MPO-16 and MPO-24, then other and vendor-specific (Type B cassette is there). "How it is mounted" (Right way up / Upside down) sits at the top of the module picker; the End card shows "· Upside down" when set.
- **Last used (2026-12-07):** the End A / End B picker opens with a Last used section above Most used: the last 3 parts picked in that picker on this browser, newest first, shared by both ends. Kept in the browser's localStorage only (`src/ui/lastUsed.ts`, tested), never in the shared link. Parts hidden by the fibre type are left out; parts that can't go there stay greyed out. Hidden until something has been picked.
- **The drawing:** every fibre in TIA-598 colours; hover or tap a fibre or port number to follow its path. Horizontal on desktop, vertical and centred on phones, with the key notes either side. Short labels on the drawing (`12F · Singlemode`, `MPO-12 · 12F`, `LC to LC`); full specs live in the parts list. Opens in lab (dark) mode.
- **Optic Tx/Rx tags (2026-12-07):** each fibre an MPO optic uses is tagged Tx or Rx from its lane map (BiDi uses its own TR / RT), to the left of the number on the wide drawing and one line further out on phones. Unused fibres stay blank.
- **Follow the light:** Play steps through the link with captions; ‹ › move one step. On phones the step box sits above the drawing, and a fixed-height floating bar appears at the bottom while stepping.
- **Layouts (owner's pick):** desktop is look A (clean drawing, legend and Save in a toolbar underneath, a Parts list card on the page). Phones are look B (parts table drawn into the drawing like a title block, Play and Save on its top-right corner).
- **Channel check:** a coloured verdict banner (TIA green works, TIA orange works with warnings, brand coral does not work), Channels / Port map tabs (the module-to-module port map is always available), issues and one-tap "Try this" fixes.
- **Plugged into: None:** an end can be just the module; the result is then a port map rather than pass/fail.
- **Save picture:** a PNG with the parts table, the result and the share link. On phones it asks Wide (the desktop drawing, made off screen; best for email and slides) or Tall (as on the phone).
- **Save PDF:** one US Letter landscape page, always in light colours: header with the link's name and date, the wide drawing as vector graphics, then three columns: parts list; channel check (verdict pill, one row per channel, notes, Try this fixes, under review); module port map and a QR code plus the address, both clickable. Desktop has a Save PDF button beside Save picture; on phones the Save menu offers Wide, Tall or PDF. jsPDF, svg2pdf.js and qrcode-generator load only when a PDF is made. Content lives in `src/ui/pdfContent.ts` (tested), placement in `src/ui/savePdf.ts`. Text uses the PDF's built-in Helvetica, so `pdfSafe` swaps characters it lacks (→ becomes ->).
- **Saved file names (2026-12-07):** pictures and PDFs are named after the link, read left to right with short part names, e.g. `100G SR4, Type B trunk 12F MM, U1 cassette 12F, A-to-B cords, 25G SR.png`. Plain equipment ports are left out; capped at 150 characters. Built by `linkFileName` in `src/ui/fileName.ts` (tested).
- **Shareable links:** the URL always holds the link. A preset is `?p=method-a`; anything else is `?a=<end A>&t=<cable>&b=<end B>`, e.g. `?a=cas-a-12~lc-ab~inv&t=trunk-a-12~SMF~APC&b=cas-a-12~lc-aa`. Bad links fall back to the default with a note.
- **Footer:** name and tagline, TIA basis, "check against the manufacturer's drawings" disclaimer, "© <year> Polarity Trace. All rights reserved." and the build date. No personal or company names (owner's decision).
- **100G SR10 (MPO-24), added 2026-11-19:** the SR10 optic (Cisco CPAK / Corning pinout: Rx fibres 2–11, Tx 14–23, each lane stacked, lane 1 = 2 and 14), a derived SR10 breakout module (MPO-24 · 20F, 10 LC ports, port p = MPO p+1 and p+13) and two examples over a Type A 24F cable (rows swap): SR10 direct, and SR10 → module → A-to-A → 10 × 10G SR (port p → p). First version paired lanes diagonally; the owner caught it and it was corrected the same day. The engine models a two-row optic receptacle and recognises the MPO-24 Type A recipes. Reference §6.9 and §4.3a(d). The module stays UNVERIFIED (A/B side of each port assumed) until its drawing is checked.
- **Parts review page:** `parts.html`, no longer linked from the main page (footer link removed 2026-12-07; open it by its address), hidden from search engines. Every part from the data in four numbered sections (1 Modules, 2 Equipment, 3 MPO cables, 4 Patch cords), each part with a reference (1A …), facts, status, source and numbered review points (1A-1 …), plus one list of all points. Content in `src/review/parts.ts` (tested); extra points per part in its `NOTES`. Letters shift if a part is added.
- **One optic list (2026-12-07):** the End card and both Plugged into cards show the same list of every optic, duplex LC and MPO, grouped by speed (10G and 25G, 40G and 50G, 100G, 200G and 400G, 800G), multimode before singlemode in each group. An optic that cannot go in that spot stays in the list greyed out with a plain reason (e.g. an MPO optic under a module's Plugged into). Every card also has an "Equipment port" group: on the End card it is the generic MPO port straight on the cable, sized to the cable (and resized when the cable changes). Built by `opticGroups` and `opticMisfit` in `src/ui/choices.ts` (tested); empty groups drop out, ready for a Singlemode/Multimode filter.
- **800G DR8 / 2×DR4 pinout checked (2026-12-07):** the MPO-16 lane order (Tx1–8 on fibres 1–8, Rx1–8 on 16–9, key up) matches the Juniper 800G optics guide, an Asterfusion DR8 datasheet and the QSFP-DD MSA. The optic is now VERIFIED (no longer "under review"); the engine map did not change. Which fibres make up each 400G port in 2 × 400G mode is PARTIAL and noted in reference §6.3.
- **Tests:** 317 engine, data and UI-logic tests, all passing.

- **Audit of PARTIAL parts (2026-12-07):** every PARTIAL/UNVERIFIED optic, cable and module checked against public sources; no fibre map was wrong. 400G SR8 and 800G DR8 / 2×DR4 now VERIFIED (MPO-16 lane k = k and 17−k, Juniper 800G guide; IEEE defers to QSFP-DD); 800G SR8 UNVERIFIED → PARTIAL (APC seen on VR8 parts). SR10 checked on all ten lanes. Results table in reference §11a.

## Decisions made

- Remembered per browser (owner, 2026-12-07): light/dark mode and the Singlemode/Multimode choice are kept in localStorage (`src/ui/prefs.ts`). With no link in the URL the site opens Method A in the last fibre type used; a shared link always opens as sent and does not change what is remembered until the user edits the link. Private browsing just forgets.

- Pick End A, the cable and End B independently, not whole-link presets. No drag and drop; tapping does the job and works on phones.
- Module fronts are numbered per connector (1–12, matching TIA-598 colours and MPO positions); the CS module front count stays per port (8 × CS). Equipment ports stay duplex 1–6 with Tx/Rx.
- Cassette labels show fibre count and SM/MM; connector types (LC, CS) belong on the cords.
- MPO-16 for 800G is in v1 (800G DR8/SR8, 400G SR8). Twin-MPO 800G optics are out of v1.
- F-U1-24-A is WARN rather than FAIL (light lands on Rx at port 13−p).
- Verdict colours: TIA green, TIA orange and brand coral (owner-approved, noted in CLAUDE.md).
- Parts are named by Type (Type A/B cassette, Type B trunk); Methods are whole links (TIA Method A/B). The owner's range is Type A modules for standard links and U1 for breakout; modules are not flipped, so the hint no longer points at Method B.
- Non-standard A-to-A cords are a NOTE, not a warning (owner, 2026-11-10): rolling cords at one end is expected. Recorded in the reference doc §3-1.
- Connector 1 is on the left on every LC module (owner, 2026-12-07): odd = Position B. Every part is drawn from its own definition (module ports in printed order, equipment Tx over Rx), so an A-to-B cord always draws crossed and A-to-A straight. Breakouts use standard A-to-B cords. Reference Revision 4.
- Copyright reads "Polarity Trace" only. The owner tried their own name and removed it; never add personal or company names to the repo.

## Open questions

1. **8-port CS module (MPO-16) wiring.** The site assumes universal-style pairing (port p = MPO p and 17−p), so 800G DR8 breakout to 8 × 100G DR works through a Type B trunk with CS-to-LC A-to-A cords. If "1 to 1, 2 to 2" means straight wiring, DR8 breakout fails with every cord and trunk. Waiting on the product drawing or the owner's reading. The straight-wiring change is kept in git stash "cs-16 straight wiring".
2. **Key up / key down.** The owner finds it confusing; it needs a plain explanation before it goes into Polarity Maps or onto the drawing (key bumps on the plugs wait on this).
3. **SR10 module wiring.** Confirm against the real breakout module's drawing: 10 ports or 12 ports with the ends empty, and which fibre of each stacked pair is the A side (decides A-to-A or standard cords). Owner has the part numbers in another chat.
4. **Connector 1 on the left (2026-12-07, reference Revision 4).** Owner's rule: LC latch up, connectors numbered left to right, so odd = left = Position B. Breakouts through universal-style modules over a Type B trunk now use standard A-to-B cords. The owner's 8F distribution module is U1 8F (VERIFIED from its label). Still open: does the owner's 12F universal module follow the same left-to-right numbering (assumed yes), and the SR10 and CS module drawings.
5. **Research, for the separate research chat:** R3-O8 (Juniper), the R3-O2 U2 TIA statement, MPO-24 adapter row swap, confirming F-U1-24-A.

## Next steps

1. **Owner review** of the parts list: answer the review points by number. The footer link stays until the owner asks to remove it.
2. **Custom domain:** get ready for polaritytrace.com (polaritytrace.ca as backup).
3. **Polarity Maps parser:** draft plain-text part format in `docs/polarity-maps.md` ([Module], [Assembly], [Cord]); parser not built.
4. **CS module wiring** once question 1 is answered.
5. **Step 6 polish:** animation, mobile, accessibility.

## History of visual rounds (all published 2026-11-09)

1. Module outline holds its rear MPO; key notes; gaps where cords and cable meet a module; card title pills; unlit fibres grey and dashed.
2. Zip-cord patch cords; tighter fibres into a smaller rear MPO; cable jacket with MPO plugs; polish buttons per fibre type.
3. Port numbers inside the module; per-end front polish (`fp:APC`); spec-style labels; parts list by end; two-sided port map.
4. Lab mode by default; short labels on the drawing; bigger text; coloured verdict.
5. Channel check with Port map tab; footer; phone drawing centred; floating step bar; layout trial A/B.
6. B on phones, A on desktop; Wide/Tall save on phones; "Follow the light"; fixed floating bar.
7. Module picker badges, grouping and mounting; footer relayout; verdict pill fits on phones.
