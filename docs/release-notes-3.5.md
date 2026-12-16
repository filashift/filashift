# FilaShift 3.5 release notes

Released December 16, 2026 (tag v3.5.0).

## Test slice in your browser

After you convert a project, "What changed?" offers a "Test slice in your browser" button on desktop browsers. It runs OrcaSlicer 2.5.4's own slicing engine, compiled to WebAssembly, on the converted project — entirely in your browser:

- pass or fail for each plate, with OrcaSlicer's own message,
- estimated print time,
- filament grams,
- layer count.

The label says what it is: "OrcaSlicer 2.5.4 · Virtual slice, not a print. About 4 MB on first use." The engine (about 3.7 MB compressed) is fetched from filashift.com only when you click the button, then kept by the browser. Nothing is uploaded — the file never leaves your device, the same promise the converter itself makes. The G-code is not offered for download; this is a check, not a print file.

Scope:

- Orca-format outputs only (OrcaSlicer, Bambu Studio, Flash Studio, Elegoo and the other Orca-family destinations). PrusaSlicer-format outputs are not offered a test slice.
- Desktop browsers. Phones show a short note instead of the button.
- Very large projects that exceed the browser's memory report "Too large to test in this browser."
- The button can be cancelled, and a slice that runs too long is stopped with a timeout message.
- Bambu Lab H3C and P3C exports are offered the test, but OrcaSlicer 2.5.4 cannot read those printers' start code, so the result reports that parse error and directs you to Bambu Studio. FilaShift does not claim a successful test slice for those printers.

Converted downloads are unchanged: the test slice only reads the converted file, and the engine runs on a copy of it. The printer, filament and process settings it uses are the same named system presets your slicer loads, refreshed on the copy, including per-slot changes — the settings in the file you download are never rewritten by the test.

## How it was checked

The WebAssembly engine was built in CI from pinned sources (OrcaSlicer v2.5.4 commit 74449c7, the orcaslicer-wasm recipe at c857ece, Emscripten 6.0.10 pinned by image digest) and shipped with a SHA-256 manifest. Every release verifies the downloaded engine against that manifest.

The engine's slice must agree with native OrcaSlicer 2.5.4 on the same converted files: same pass or fail per plate, exact layer count, and print time and grams within 2 percent (with a floor of 30 seconds and 0.05 g for tiny prints). During the release checks this agreement is verified on a fixed set of projects and destinations — including Bambu Lab H3C/P3C exports, where both engines reject the same files with the same start-code parse errors — and on extra projects supplied by the release tester. This was a virtual bench, not hardware evidence: no claim is made that the result matches any particular printer in physical use.

The engine runs only on the visitor's own file, inside a Web Worker, with no network access beyond fetching the engine and its presets from filashift.com. The site's Content-Security-Policy was extended with exactly one directive to allow WebAssembly compilation ('wasm-unsafe-eval'); it still does not allow general script evaluation, and Trusted Types stay enforced.
