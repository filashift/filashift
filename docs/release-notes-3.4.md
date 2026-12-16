# FilaShift 3.4 release notes

Released December 12, 2026 (tag v3.4.0).

## Choose plates before you export

When a project has more than one plate, a "Plates to include" checklist appears before you convert. Every plate is ticked to start with. Untick any you don't want, then pick how to download them:

- **One file:** a single project that holds only the plates you chose, renumbered 1, 2, 3 in their original order.
- **One file per plate:** one project per chosen plate, each with its own download link, plus "Download all plates (.zip)", which puts the same files in one .zip made in your browser.

Convert stays off until at least one plate is chosen. The "What changed?" summary and the load list say which plates are included, for example "Plates included: 1, 3 of 3". Projects with one plate look and work as before. With every plate chosen, the download is exactly the file earlier versions made. Converting several files at once (batch) still exports every plate.

Each plate keeps its objects, their positions on the plate, filament assignments, plate settings, thumbnail, prime tower position, layer pauses and colour paint. Nothing from the unchosen plates is left in the file.

## Copies on several plates

A fix for projects where one object has copies on different plates: each copy now stays on its own plate and in its own spot. Before, every copy was placed as if it sat on the same plate, which could move copies onto a prime tower (OrcaSlicer reported G-code conflicts), leave a small-bed plate looking empty to Bambu Studio, or make PrusaSlicer reject the whole project as outside the print volume. Projects without such copies convert exactly as before (456 conversions across 76 printers compared file by file).

## How it was checked

Every chosen-plate combination was compared, plate by plate, with the full conversion (98 combinations from three test projects across seven destination setups), and every converted plate was checked to keep each item, copies included, in place. The files were then sliced in their destination slicers' command-line tools: Bambu Studio 02.09.02.62 (Bambu Lab A1, A1 mini), OrcaSlicer 2.5.3 (Snapmaker U1, Creality Ender-3 V3 SE, Flashforge AD5X, Prusa Core One MMU3) and PrusaSlicer (Prusa Core One MMU3 native output). This was a virtual bench, not hardware evidence. Other vendor slicers (Orca-FlashForge, Creality Print, Elegoo, Anycubic) were not part of this test, so no new compatibility claim is made for them.

Conversion of projects you don't trim is unchanged, as are printer profiles and compatibility claims.

## Updates since 3.4.0

- **3.4.1 (Dec 12):** Polymaker store links on the filament pages now use FilaShift's Polymaker Ambassador link and show the store code FILASHIFT. The link opens the same product page as before. Polymaker is added to the list of affiliate programs on the privacy page. Conversion is unchanged.
- **3.4.2 (Dec 12):** The filament prices page has a "Shop Polymaker, code FILASHIFT" store link next to the ELEGOO and Flashforge links, in all four languages.
- **3.4.3 (Dec 12):** The Polymaker store link now reads "Shop Polymaker (affiliate link)", matching the other store links. The code FILASHIFT still shows next to Polymaker offers.
- **3.4.4 (Dec 12):** The filament buying guide for five printers shows the ELEGOO, Flashforge and Polymaker store links together, next to its commission notice.
- **3.4.5 (Dec 13):** Test data links ("Test data (JSON)", "Sample result", the printer list and WonderMaker results) open in a new tab, so the converter stays open behind them. They also work on the Spanish, German and French pages, where some used to show a not-found page.
- **3.4.6 (Dec 13):** Test data now opens in a window on top of the page, with Close and Download JSON buttons, so you can always get back to the converter. This includes FilaShift saved to a phone's home screen, which has no back button.
- **3.4.7 (Dec 13):** A review of every link on all 93 pages in four languages. Links to other websites (printer manuals, spool sizes, the source code on GitHub) now open in a new tab, so FilaShift stays open. The security contact file and the sample's test record open in the same window as the test data. Every internal link was checked and leads to a real page.
- **3.4.8 (Dec 13):** Release checks now also confirm that every page has a link back to the main page in its top bar. No visible change.
- **3.4.9 (Dec 14):** Maintenance: the printer catalog is sorted exactly as the profile build regenerates it, so weekly rebuild checks stay clean. The printer list itself is unchanged; no printer, price or conversion output changed.
- **3.4.10 (Dec 14):** Maintenance: the release check that opens the How it works, Printers and Converter sections now waits longer and retries once, so slow check machines no longer report a false failure. No visible change.
- **3.4.11 (Dec 14):** Fix: converted projects for PrusaSlicer keep the pause or filament change on every plate when a plate prints with a single tool on a multi-tool printer (Prusa XL and MMU3 setups). Before, PrusaSlicer could skip those pauses on plates 2 and later. Single-tool Prusa printers and other slicers are unchanged.
- **3.4.12 (Dec 15):** Printers with a single nozzle size in their slicer profile now show that size (0.4 mm) in the converter, with a note to set a different fitted nozzle in your slicer. Display only; converted files are unchanged.
- **3.4.13 (Dec 15):** Maintenance: printer profiles refreshed from OrcaSlicer 2.5.4 (upstream bed-temperature, chamber-temperature and Creality K2 updates; 91 of 239 profiles changed). The tested-printers evidence was re-run on the virtual bench: every printer keeps its recorded result, and the WonderMaker guidance now names OrcaSlicer 2.5.4. No printer was added or removed.
- **3.4.14 (Dec 15):** Added 0.25 mm nozzle options for 31 printers whose OrcaSlicer profiles include one, among them the Anycubic Kobra S1 Max, Flashforge AD5X and Creator 5, Voron printers and Prusa printers (with native PrusaSlicer output). Converted projects use the printer's own 0.25 mm presets. Tested by slicing in OrcaSlicer 2.5.4 and PrusaSlicer on a virtual bench, not on physical printers. Other nozzle sizes are unchanged.
- **3.4.15 (Dec 16):** What changed? now lists six ready-to-slice checks, each marked OK, adjusted for your printer, or to check in your slicer.
- **3.4.16 (Dec 16):** When a downloaded project includes its last slice, FilaShift shows that original print time and filament, labeled for the printer it was sliced for.
- **3.4.17 (Dec 16):** Projects with more colors than slots now get a one-line plan: how many pauses, or which colors share a slot.
- **3.4.18 (Dec 16):** Prime tower fix: when a prime tower is narrowed to fit beside the model, OrcaSlicer now keeps the narrowed width when it opens the file instead of restoring the printer's wider default.
- **3.4.19 (Dec 16):** Generic filament presets now use the shared OrcaSlicer library's settings instead of similarly named printer-brand defaults. This corrects material settings and can remove unnecessary temperature and plate warnings.
