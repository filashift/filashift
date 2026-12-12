# FilaShift 3.3 release notes

Released December 12, 2026 (tag v3.3.0).

## My spools

A collapsed "My spools" panel under the converter settings lets you list the spools you own (material, colour and an optional name, up to 60). After a conversion, the "What changed?" summary and the load list show which slots you have a matching spool for: same material and a close colour. It does not check reel size or whether the spool fits your feeder. The list is kept only in this browser (localStorage), is never sent anywhere, and "Forget my spools" removes it. The privacy page says so in all four languages.

## Load list

Every "What changed?" summary (sample, batch and single file) has "Download load list (.txt)": a plain-text list of the converted file, target printer and process, and for each slot the filament type, colour and preset, with the source file's filaments and part labels. It is built in your browser from the finished conversion. The downloaded project is unchanged and nothing is added to the 3MF. The list uses FilaShift's general "slot" wording rather than each brand's own name for its feeder.

## Printer search

The printer list ranks whole-word model matches first, then word-start matches, then looser matches, so typing "K1C" selects the Creality K1C instead of another brand. The same printers are found as before, and the request-a-printer form still appears when nothing matches.

Conversion output, printer profiles and compatibility claims are unchanged.

## Updates since 3.3.0

- **3.3.1 (Dec 12):** The release notes in the footer use the final 3.3 wording, with one line each on how My spools matches (material and approximate colour only), what the load list contains, and how printer search orders results, in all four languages.
