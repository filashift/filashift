# Parts guide: Ops handoff

Development follow-up to 3.0, not part of its release notes. Run site regression before requesting PM go-live approval. Do not deploy on development sign-off alone. Ops owns the changelog.

## Configuration and evidence

- `/parts` and the collapsed successful conversion report share a category catalog. The printer picker reads `/profiles/index.json`; a family override affects search wording or adds an optional accessory. A family is never proof of fit.
- Launch catalog: eight common categories and one optional feeder category. No individually verified products. Each commercial link is a tagged search, marked as search results, with no price, availability, product photograph or rating. The report follows the download, warnings and settings details.
- The existing `/data/config.json` key `amazonTag` is the fallback for both placements. For independent reporting set `amazonPartsReportTag` and `amazonPartsPageTag` to approved Associates IDs. No new account, tracking code or tag creation is required. A missing or malformed effective tag suppresses that placement's shopping links.
- To manage mappings without rebuilding, copy `parts-guide.json` to `/data/printer-parts.json`, validate the data, then set `partsCatalogExternal: true` in the existing config. Replace the external file atomically. To roll back, remove this switch or set it to false. To suppress only the result block, set `partsReportEnabled: false`. Config and catalog refresh on a fresh page load.
- Add an exact product only under `models[printerId][category]` as `{ "asin": "...", "source": "https://..." }`. An editor must confirm the exact SKU and printer against an official manufacturer reference; check variants, nozzle size and optional feeder. Never infer fit from a search result or another model in the same family. Remove any doubtful record to revert to search.
- Run `BASE=https://<staging-host> node scripts/check-parts-links.mjs` on the candidate and when changing external data. The same check runs in the existing live release workflow after deployment. The check validates configured tag syntax, model and category references and probes bare product URLs without sending affiliate clicks. A 404/410 fails; blocked or inconclusive responses need manual review. A successful HTTP status does not prove fit, stock, attribution or Associates-account ownership.
- There is no price integration. A future approved pricing project must use an authorized feed or API, with separate review of credentials, display obligations and expiry. Do not scrape Amazon or add an analytics pixel to measure this test.

## Functional checks

Run `npm run check`, `npm run build`, `node scripts/check-parts-links.mjs` and `TD=/path/to/bench PRUSA_FIXTURE=/path/to/prusa.3mf node scripts/check-parts-guide.mjs`. The browser test uses disposable placement tags, an isolated same-origin preview, and a controlled ZIP clock for on/off byte comparisons. Set `CHROME` for an alternate Chromium executable. Run `node scripts/prerender.mjs` after the build to generate localized static pages and the sitemap.

The four sample comparisons are a converter isolation check, not destination-slicer verification. Existing compatibility claims do not change. Ops should also exercise batch results, unpublished/staging config, localized entry links and the standard release regression before go-live.
