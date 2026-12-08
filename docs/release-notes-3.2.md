# FilaShift 3.2 release notes

Released November 30, 2026 (tag v3.2.0).

## Parts for your printer

A new Parts for your printer page (`/parts`, also in Spanish, German and French) lists common spare parts and supplies for the printer you choose: nozzles, build plates and sheets, PTFE tubing and couplers, hotend spares, filament dryers, cleaning tools, adhesion aids and spare-part kits, plus feeder parts for printers with an optional multi-material feeder (Bambu Lab AMS and AMS lite, Creality CFS, Prusa MMU3). It covers all 239 printer profiles. The same list appears, collapsed, at the end of a successful conversion report for the destination printer.

Each link opens an Amazon search for that printer model and part. They are search results, not verified matches: check the exact model, nozzle type and size, and any optional feeder before ordering. FilaShift shows no prices, ratings or product photos, and the links are labelled as Amazon affiliate links ("As an Amazon Associate we earn from qualifying purchases").

Conversion runs in your browser as before and the downloaded project is unchanged (four sample projects compared byte for byte with the list on and off). The page adds no trackers, cookies or third-party requests; a request goes to Amazon only if you open a link.

## Updates since 3.2.0

- **3.2.1 (Nov 30):** Printer parts is in the top menu, right after Filament prices, with a small "New" label. The home page links to it as "Find parts for your printer".
- **3.2.2 (Nov 30):** The sample project download, and the test record link, work on the Spanish, German and French pages. They used to point to a missing address. Old addresses now redirect to the real file.
- **3.2.3 (Nov 30):** The Parts page has short tips on choosing each part type (for example, how to identify a nozzle or check PTFE tube dimensions) and clearer search titles in all four languages.
- **3.2.4 (Nov 30):** Filament prices in the top menu also has the "New" label.
- **3.2.5 (Nov 30):** The release notes in the footer list these updates and the 3.1 change. Clicking the version number next to the FilaShift name opens them.
- **3.2.6 (Nov 30):** The version number link now reaches the notes on long pages too.
- **3.2.7 (Nov 30):** Faster first load and accessibility fixes from a Lighthouse review: the font list is built into the page instead of loading separately, the logo file is smaller, unused code was removed from the main script, pinch-zoom works on phones, two buttons have names for screen readers, and blue text on the dark header and footer is easier to read.
- **3.2.8 (Nov 30):** The page script is about half its former size. The converter card loads when you point at or tap the file area, Spanish, German and French text loads only for visitors who use that language, and the converter page fetches its printer list sooner.
- **3.2.9 (Nov 30):** Security and stability: the browser now refuses injected scripts and HTML (Trusted Types), secure connections are required on every filashift.com address, and the converter panel no longer jumps while the page loads.
- **3.2.10 (Nov 30):** The page responds sooner while it starts up: the first render is split into short steps instead of one long one.
- **3.2.11 (Nov 30):** Undoes the 3.2.10 startup change, which could ignore a very quick first click or tap. A file chosen while the page is still starting up is now kept.
- **3.2.12 (Nov 30):** Maintenance: language packs are now picked from a fixed list of the four supported languages (code-scanning hardening, no visible change).
- **3.2.13 (Dec 1):** The printer list now labels each result with its bed size in mm and how many filaments it holds (for example "180×180 mm · 1 filament"), in all four languages.
- **3.2.14 (Dec 1):** Maintenance: search engines that use IndexNow (such as Bing) are told only about pages that changed in each release. No visible change.
- **3.2.15 (Dec 1):** Every page now has its own search and sharing title and description, sized for search results, in all four languages. Also a security update to a build tool package.
- **3.2.16 (Dec 2):** The two nameplate comparison pictures in the MakerWorld to Flashforge guide now have descriptive text for screen readers and search engines, in all four languages. A release check now stops any page picture without that text.
- **3.2.17 (Dec 8):** Printer names no longer show a raw underscore: the four Creality K1-family CFS-C printers now read, for example, "Creality K1C CFS-C" in the printer list, on the printer button and in conversion messages. Converted files are unchanged.

None of these change conversion output, prices or affiliate settings.
