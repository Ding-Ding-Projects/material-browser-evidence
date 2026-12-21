# Material Browser evidence

Browse the [interface gallery](https://ding-ding-projects.github.io/material-browser-evidence/) or read the [evidence method](https://ding-ding-projects.github.io/material-browser-evidence/evidence.html).

The gallery publishes all 40 original images in the product's approved inventory. The latest three show current world-preset and Personalize states from capture source `62563ae1626f966bd063ce0e38c53353de84ba22`; 37 earlier images retain their own source revisions and limits. Each card links to the product image and exact source inventory. Dates or routes absent from their source records are explicitly unavailable.

The [22 October historical gallery](https://ding-ding-projects.github.io/material-browser-evidence/archive/2026-10-22/) preserves its eight images, original inventory, pages and capture claims unchanged. Original public image paths also remain present.

## Stage and build

Run `node scripts/stage-approved-assets.mjs --source <product repository>` to verify source revision `d82ebd2df19bb86cef00b038d03e05d7b02058d2`, the 40-entry approval list, each PNG hash and source inventory row, and decoded image dimensions. The command copies original bytes without image transformation, preserves existing WorldLens paths and writes the full 40-row gallery inventory. The earlier WorldLens-only route remains available for that historical set.

Run `build.bat` on Windows to create the static site in `site/`. This gallery has no installable application target; `build-installer.bat` intentionally returns failure. A Linux validation may copy `public/` to `site/` and serve those exact static bytes, but that does not establish execution of the Windows batch entrypoint.

The earlier gallery deployment and live route verification are preserved in `docs/evidence/live-verification-2026-10-24.json`. The expanded 40-image publication is tracked in [HANDOFF.md](HANDOFF.md); its build, live routes and image hashes remain pending until their checks are recorded.

## Publication workflow

```mermaid
flowchart LR
    A[Inspected product originals] --> B[Validate source and hashes]
    B --> C[Stage unchanged PNGs and inventories]
    C --> D[Build and inspect static gallery]
    D --> E[Publish main through GitHub Pages]
    E --> F[Verify live routes and image hashes]
```

## Dim Sum condition

The dim sum code (the dim sum surprise, its switch and the dim sum release code
names) can never be turned off and may not be modified, removed or bypassed
without written permission. See `LICENSE`.

## Feature conditions

Each feature the software ships is protected by its own condition in `LICENSE`. No one may modify,
remove, disable or bypass a protected feature without written permission.
