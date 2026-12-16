# FilaShift 3.6 release notes

Released December 16, 2026 (tag v3.6.0).

## FilaShift for Business

A new page for print farms, classrooms and manufacturers:

- **Print farms & education** — from US$149. Convert classroom or production projects for new printers, with files grouped by printer and a list of projects that need attention.
- **Manufacturer testing** — from US$750. See where your slicer accepts or rejects converted projects, with an independent report and steps to reproduce each failure.

The page includes a sample report with illustrative data for a fictional printer family — clearly labeled as not measured results. Checks use virtual slicers only; they do not verify a physical print or certify hardware. Sponsors fund tests, but FilaShift controls the method and reports failures even when a sponsor pays; a sponsor cannot pay for a passing result. The free converter stays exactly as it is.

Two quiet links point the right people there: after a completed batch conversion with at least two successful conversions, a "Managing a larger printer fleet?" link offers migration services (it carries no file or printer details), and the About page links to business services under "Get in touch".

## Inquiries and privacy

Each service has a private inquiry form. Inquiries go to a separate private queue on FilaShift's US server, reviewed only by authorized staff, and the original inquiry is deleted six months after receipt. That six-month period does not apply to invoices or accounting records. No payment details are collected on the site, inquiries are not added to marketing lists, and nothing about the free converter changed: project files still never leave your device.

## How it was checked

The inquiry queue was tested directly against the live API: validation of every field, rate limits, duplicate and retried submissions (a retry after a lost response reuses the same reference), and complete separation from the problem-report inbox. The six-month deletion was verified against synthetic records on exact-expiry, month-end and leap-year boundaries. The business page, the batch link and the About link were checked in English, Spanish, German and French at phone, tablet and desktop widths, including keyboard-only use, the privacy notice in all four languages, and that individual downloads and ZIP files still work after the links appear. The converter engine and printer profiles are unchanged from 3.5.0, and sample conversions were compared file by file with the 3.5.0 output.

## Updates since 3.6.0

- **3.6.1 (Dec 16):** The For business item in the site header now carries a NEW badge, matching Filament prices and Printer parts, so the new page is easier to spot. It appears in all four languages.
