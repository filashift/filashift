# FilaShift 3.0 release notes

Released November 29, 2026 (tag v3.0.0).
When you move a 3MF project to a different printer, three questions come up before you slice: Will it fit on my bed? Where will the colors go? Do I have enough filament? FilaShift 3.0 helps you answer those questions before you print. Your project files stay on your device, and you don’t need an account.

## Check the project before you slice

- **See the model against your bed.** The conversion preview compares each plate’s estimated footprint with the selected printer’s bed at the same scale. Open the 3D preview to see the model against the target bed grid. A footprint inside the rectangle is a width-and-depth check, not a guarantee of height or clearance; check the final layout in your slicer.
- **Check whether your spool has enough filament.** Enter the grams of filament left, excluding the empty spool. FilaShift compares that amount with the original project’s per-filament estimates, combining amounts mapped to the same slot and keeping planned swap spools separate. If the file doesn’t contain a complete estimate, FilaShift says so rather than guessing. Re-slice for the final amount on your printer.
- **Use a filament swap when colors change by height.** We verified the existing pause option with a two-color test model that needed one swap at 20 mm. Bambu Studio for the Bambu Lab A1, OrcaSlicer for the Ender-3 V3 SE, and PrusaSlicer for the MK4S each produced a file with a swap or pause command. These were slicer tests, not physical prints. A pause is not a substitute for separate filament slots when the colors share a layer.

## Get from file to converter with fewer steps

- **Drop files anywhere on the converter page.** Drag an editable 3MF or STL onto the page and release when prompted. The file picker is still available.
- **Pick up where you left off.** FilaShift can remember the printer, nozzle and slot count you choose on this device. A printer-specific guide still opens with its intended printer. Use “Forget saved printer settings” to clear your saved choice.
- **Convert more easily on a phone.** The Convert button stays within reach as you scroll through a file’s settings, and the filament-slot controls have larger touch targets. This applies to the mobile website and installed web app, not the separate native iOS developer preview.

## Know when to convert and what a slicer message means

- **A clearer homepage.** The converter sits directly below the navy header artwork. Speed and recenter controls are under “More options” in the printer panel, and the homepage links directly to [slicer test results](https://filashift.com/tested).
- **FAQ entries you can find by the message on screen.** The [FAQ](https://filashift.com/faq) explains Bambu Studio’s “load geometry data and color data only” message and OrcaSlicer’s “loading geometry data only” and “Invalid values found in the 3MF” messages. The answers distinguish a project opening from a project slicing successfully.
- **A guide to when conversion is worth it.** For a simple one-color model that opens with the right settings, switching printers in your slicer may be all you need. [Why convert a 3MF?](https://filashift.com/guides/why-convert-3mf) explains when conversion helps preserve painted colors, plate layouts and print settings, and what to check afterward. The guide and FAQ are available in English, Spanish, German and French.

Slicer and interface checks were run on a virtual bench, not with physical printers. Fit, filament and pause results describe what the slicers produced, not a guarantee of a physical print.
