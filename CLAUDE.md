# Polarity Trace: MPO polarity visualizer

Repo: `polarity-trace`. Intended domain: polaritytrace.com (polaritytrace.ca as a backup).

An interactive static website that shows how light travels from Tx to Rx through MPO trunks, cassettes, patch cords, harnesses and optics. The audience is a fibre manufacturer's sales team and their key customers.

## Owner
The owner works in sales, not engineering. Explain things plainly, give clear "how to run it" steps, and push back directly if something looks wrong.

## Non-negotiables
- **Correctness first.** All polarity logic lives in a pure engine module with unit tests. The UI only renders engine output.
- **Data-driven components.** Every trunk, cassette, cord and optic is defined in data files with `source` and `verified` fields. Never guess a pinout silently. Mark it unverified and tell the owner.
- **Unbranded.**
  - Use the colours and fonts from `/brand` only.
  - Never put the company name, logo or wordmark in the UI, metadata, PDF export or README.
  - The site has its own Polarity Trace logo (`src/ui/Logo.tsx`, same drawing in `public/favicon.svg`). It may also use the TIA fibre colour orange `#F28C28`, as approved by the owner. The verdict pill and banner use TIA green `#2E9E4F` (works), TIA orange (works with warnings) and brand coral (does not work), also owner-approved.
- **No backend.** The link lives in the URL so links are shareable. Only this browser's own preferences (light/dark mode, fibre type) are kept in localStorage via `src/ui/prefs.ts` (owner, 2026-12-07); a link in the URL always wins.
- **Mobile matters.** Shared links will often be opened on phones.

## Standards and references
- **`docs/polarity-reference.md` is the source of truth.** It holds the researched, cited maps with VERIFIED, PARTIAL or UNVERIFIED status. Data and tests come from it. Never contradict it silently.
- Polarity methods follow TIA-568 Methods A, B and C. Fibre colours follow TIA-598.
- Optic lane maps come from IEEE 802.3 and the relevant MSAs.
- Universal polarity cassette (Panduit-style) mapping: MPO 1,12,2,11,3,10,4,9,5,8,6,7 → LC 1–12. It is used with a Type B trunk and A-to-B duplex cords at both ends.
- MPO-16 has a different key offset and does not mate with MPO-12. Flag it whenever this happens.

## Defaults
- Cassettes are male (pinned) and trunks are female.
- On first page load (no URL state), show TIA Method A in singlemode: the same 12F Type A cassette at both ends (key-up/key-down rear adapter, male, MPO-12 APC), a 12F Type A trunk (female, APC), duplex LC UPC fronts and LC duplex patch cords: A-to-B (standard) at one end and A-to-A at the other, so the first view is a working link (house default cord assumed A-to-B until confirmed). Offer "Common mistake: Method A with standard cords at both ends" as a preset. Port 1 → port 1. This mirrors a rack-to-rack link. Optics are optional and off by default; without them each end is a generic equipment port (Tx | Rx).
- Gender mismatches are a soft warning only.
- Polish: APC on singlemode MPO, UPC on multimode MPO, with per-optic exceptions (reference §6.0). A key-up/key-up adapter on APC is a BLOCK.
- Labels use `MPO-<positions> · <lit>F` (e.g. MPO-12 · 8F). Never show a bare "MPO-8".

## v1 scope
- Layout: [duplex cord + optics]? → End A (cassette, MPO optic, or MPO optic behind an adapter panel) → one MPO cable → End B → [duplex cord + optics]?
- One MPO cable, plus one exception (owner, 2026-11-27): at either or both ends, an MPO optic may sit behind one adapter panel (key-up/key-down or key-up/key-up) with one MPO patch cord. The patch cord reuses the trunk definitions; a new panel starts with a Type A cord. Plan: `docs/plan-mpo-adapter-end.md`.
- Cassettes have exactly one rear MPO. No conversion trunks or cords, harnesses, two-trunk chains, more than one adapter per end, or SN/MDC yet.
- Public repo: never write the company name or any person's name into any file.

## Workflow
- Plan before building and wait for approval on the plan.
- Work in small steps and run tests before saying a step is done.
- Commit with clear messages. Deploy to GitHub Pages with GitHub Actions.

## Progress
`docs/STATUS.md` says where the build is, the decisions made, open questions and the next step. Read it at the start of a session and update it after each step.

## Folders
- `/brand`: brand guide and assets (colours and fonts only)
- `/src/engine`: polarity engine plus tests
- `/src/data`: component definitions
- `/src/ui`: React components
