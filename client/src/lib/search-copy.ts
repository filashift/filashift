// Editorial copy is not truncated at runtime. The prerender gate validates the actual sitemap HTML.
import type { Lang } from "./i18n";
export type SearchCopy = Record<string, [string, string]>;
export const searchCopy: Partial<Record<Lang, SearchCopy>> = {
  en: {
    "/business": ["3MF migration and slicer testing services","Request a quote for moving a 3MF library to new printers or testing how a slicer handles projects. Get a report of results and exceptions."],
    "/": ["Free 3MF Converter for 3D Printers", "Convert 3MF files in your browser for {count} printers from Bambu Lab, Flashforge, Creality, Prusa and more. Check colors, plates and settings in the report."],
    "/filament": ["Compare 3D printer filament prices per kg", "Compare filament by price per kilogram rather than by spool price. Filter by material, brand, diameter or pack size to compare offers from brand stores."],
    "/parts": ["3D printer parts: nozzles, beds and spares", "Choose your 3D printer to find replacement parts. Learn how to identify a nozzle, compare build plates and check PTFE tube dimensions before you buy."],
    "/faq": ["3MF conversion questions and answers", "Find answers about 3MF conversion, file limits, supported printers and slicers. Learn what changes in the project and what to check before you print."],
    "/guides": ["3MF conversion guides: STL, MakerWorld and Prusa", "Choose a guide for your source file and target printer. Follow examples for MakerWorld projects, multicolor 3MF files and exports to STL or OBJ."],
    "/tested": ["Printer test results by slicer", "Look up a printer to see which sample projects were sliced, the slicer version used and the recorded results. Slicer tests are not physical print tests."],
    "/about": ["About the FilaShift 3MF converter", "Learn why FilaShift was built, how its browser-based converter adapts projects for different printers and how the team checks results in slicers."],
    "/contact": ["Contact FilaShift support", "Contact the FilaShift team about a conversion problem, a question or a partnership idea. Use the report form to describe what happened with your project."],
    "/creators": ["Designers of multicolor 3MF projects", "Browse creators who publish multicolor 3MF projects. Discover designers and explore their work before choosing a project to convert for your printer."],
    "/privacy": ["Privacy policy for the 3MF converter", "Read how FilaShift handles project files, site data and information you choose to send. Learn which processing happens locally in your browser."],
    "/terms": ["Terms of use for the 3MF converter", "Read the terms for using FilaShift, including your responsibilities when using converted files, warranty disclaimers and limits on liability."],
    "/source": ["Source code, license and third-party notices", "Find the FilaShift source code on GitHub and read its AGPL license. Review third-party credits and trademark notices for the browser-based converter."],
    "/guides/filament-buying-guide-five-printers": ["How to choose a first spool for five printers", "Pick a first spool for the Creator 5 Pro, A1, X1 Carbon, MK4S, or U1. Check the material, reel fit, and feeder before comparing live prices."],
    "/guides/3mf-to-stl": ["How to convert 3MF to STL or OBJ", "Export geometry from a 3MF file without uploading it. See how STL and OBJ handle units, part positions and colors, and what the mesh formats leave out."],
    "/guides/makerworld-to-flashforge": ["MakerWorld print profiles for Flashforge", "Start with the MakerWorld print profile, not an STL. See how to map colors for an AD5X or Creator 5 and preview the sliced plate before printing."],
    "/guides/makerworld-to-creality": ["Using MakerWorld projects with Creality printers", "Download a MakerWorld project 3MF for your Creality printer. Check CFS slots or single-spool colors, then re-slice and preview the plate."],
    "/guides/bambu-to-snapmaker-u1": ["Bambu Studio 3MF projects on the Snapmaker U1", "Move a MakerWorld or Bambu Studio project to the Snapmaker U1. Map its colors to the four toolheads, then check the assignments in your slicer."],
    "/guides/prusaslicer-to-bambu": ["PrusaSlicer 3MF to Bambu Studio or OrcaSlicer", "Move a PrusaSlicer or Printables 3MF to Bambu Studio or OrcaSlicer. See how parts, painted colors and key settings are handled during conversion."],
    "/guides/flashforge-creality-to-bambu": ["Flashforge and Creality projects in Bambu Studio", "Bring projects from Orca-based slicers into Bambu Studio. Follow the guide for Flashforge, Creality or Snapmaker and check the converted project."],
    "/guides/multicolor-3mf": ["How to convert multicolor 3MF projects", "See how FilaShift handles painted colors, plates and color changes in a multicolor 3MF, including what happens when the target printer has fewer slots."],
    "/guides/creality-print-to-bambu": ["Creality Print, Elegoo and Anycubic 3MF to Bambu", "Convert a Creality Print, ElegooSlicer or Anycubic Slicer Next project for Bambu Studio. Check AMS slot mapping and see which source settings change."],
    "/guides/bambu-to-prusaslicer-mmu3-xl": ["Bambu 3MF to PrusaSlicer for MMU3 and XL", "Move a Bambu Studio or MakerWorld 3MF to PrusaSlicer for an MMU3 or XL. Review the system presets, painted colors and arrangement of the print beds."],
    "/guides/bambu-h3c-p3c-multicolour": ["Multicolor 3MF on Bambu Lab H3C and P3C", "See how 3MF colors map to PrintTools on the H3C and P3C. Learn how the H3C TPU tool and shared AMS affect the assignments before slicing."],
    "/guides/why-convert-3mf": ["When to convert a 3MF for another printer", "Decide when to open a 3MF directly and when to convert it. Compare what happens to colors, plates and print settings in Bambu Studio and OrcaSlicer."],
  },
};
