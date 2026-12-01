# VFeTiCr Alloy Atlas

> **Under construction:** This project is actively being developed, so features and content may change.

**Live page:** [https://lukasdancak.github.io/vfeticr-find-view/](https://lukasdancak.github.io/vfeticr-find-view/)

## About

My master’s thesis at the Faculty of Materials, Metallurgy and Recycling (FMMR) of the Technical University of Košice (TUKE) focused on hydrogen storage in V–Fe–Ti–Cr alloys. This work introduced me to the relationship between alloy composition, material properties, and hydrogen-storage performance.

VFeTiCr Alloy Atlas is a hobby project I created to explore possible compositions in this four-element system. It lets users browse and filter a precalculated set of V–Fe–Ti–Cr compositions by properties such as vanadium content, average valence electron concentration (VEC), average lattice parameter, and the vanadium-to-iron weight ratio. Matching compositions are shown in a table and an interactive composition map.

The app also includes elemental reference properties and editable material price estimates to help compare compositions from both materials and cost perspectives. Its calculations are intended as a practical exploration aid—not a substitute for experimental validation or a detailed thermodynamic analysis.

For comments, suggestions, or ideas for improvement, contact me at [lukas.dancak@gmaill.com](mailto:lukas.dancak@gmaill.com).

A static React application for exploring the integer-composition V–Fe–Ti–Cr alloy system. It includes a precalculated dataset of 176,851 compositions, property filters, a 3D tetrahedral composition plot, editable price assumptions, and indicative feedstock-cost ranges.

## Run locally

```sh
npm ci
npm run dev
```

The development command generates `public/alloys.data` (a gzip-compressed binary file) before starting Vite. The generated file is ignored by Git and can be recreated at any time.

## Validate and build

```sh
npm run lint
npm run build
```

The production build regenerates the compressed dataset, runs the TypeScript project build, and creates the static site in `dist/`.

## GitHub Pages

The GitHub Actions workflow builds and deploys the site to GitHub Pages when changes are pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository. The Vite base path is derived from the repository name in GitHub Actions.

## Data notes

- Atomic weights use the CIAAW 2024 standard atomic weights: [ciaaw.org/atomic-weights.htm](https://www.ciaaw.org/atomic-weights.htm).
- The reference lattice parameters and VEC values follow the values recorded in the project specification. The β-Ti room-temperature extrapolation is used for composition averages.
- Price ranges are approximate user-provided estimates without source citations or publication dates. They are editable and stored in the visitor's browser.
- Costs are theoretical feedstock estimates; they exclude processing, yield loss, shipping, taxes, and other costs. The bulk FeV80 quote is per kg of contained vanadium and is converted using the 80 wt.% V content.
