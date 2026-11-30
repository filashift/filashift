# FilaShift 3.1 release notes

Released November 29, 2026 (tag v3.1.0).

## Know whether a quarter-turn helps a plate fit

When a plate's estimated footprint is wider or deeper than the selected printer's bed, the conversion preview now tells you which of two things applies:

- **A 90° turn fits.** The footprint fits inside the bed rectangle once it is turned. Rotate the layout in your slicer and check clearances.
- **A 90° turn alone is not enough.** For separate parts, try Arrange or move some parts to another plate.

The check compares width and depth only. It doesn't account for height, brim, toolhead or other clearances, and FilaShift doesn't rotate or change your exported project. When FilaShift can't verify a plate's footprint, it says so and gives no turn advice. The messages are available in English, Spanish, German and French.

On a virtual bench (not hardware evidence), a 205 × 270 mm footprint for the Anycubic 4Max Pro (270 × 205 mm bed) was rejected by OrcaSlicer 2.5.2 as placed, sliced to G-code when turned 90°, and was rejected again at 0.01 mm over the bed. These were slicer tests, not physical prints.
