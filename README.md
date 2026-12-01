# Alloy Atlas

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
