export const ROW_WIDTH = 11

export const FIELD = {
  vAt: 0,
  feAt: 1,
  tiAt: 2,
  crAt: 3,
  vWt: 4,
  feWt: 5,
  tiWt: 6,
  crWt: 7,
  vRatio: 8,
  lattice: 9,
  vec: 10,
} as const

export const ELEMENTS = [
  {
    symbol: 'V',
    name: 'Vanadium',
    structure: 'BCC',
    atomicMass: 50.9415,
    lattice: 3.024,
    vec: 5,
    color: '#f37b4c',
  },
  {
    symbol: 'Fe',
    name: 'Iron',
    structure: 'BCC (α-Fe)',
    atomicMass: 55.845,
    lattice: 2.866,
    vec: 8,
    color: '#65a7ff',
  },
  {
    symbol: 'Ti',
    name: 'Titanium',
    structure: 'BCC (β-Ti)',
    atomicMass: 47.867,
    lattice: 3.27,
    vec: 4,
    color: '#c4aa68',
  },
  {
    symbol: 'Cr',
    name: 'Chromium',
    structure: 'BCC',
    atomicMass: 51.9961,
    lattice: 2.884,
    vec: 6,
    color: '#42b89a',
  },
] as const

export const ELEMENTS_SOURCE =
  'https://www.ciaaw.org/atomic-weights.htm'

export const PRICE_TIERS = [
  { id: 'bulk_wholesale', label: 'Bulk wholesale · 25 kg+' },
  { id: 'eu_retail_lab', label: 'EU retail / lab · ~1 kg' },
] as const

export type PriceTier = (typeof PRICE_TIERS)[number]['id']
export type PriceRange = { min: number; max: number }
export type PriceBook = Record<string, Record<PriceTier, PriceRange>>

export const DEFAULT_PRICES: PriceBook = {
  Fe: {
    bulk_wholesale: { min: 1.5, max: 4 },
    eu_retail_lab: { min: 15, max: 105 },
  },
  Ti: {
    bulk_wholesale: { min: 6, max: 14 },
    eu_retail_lab: { min: 35, max: 75 },
  },
  Cr: {
    bulk_wholesale: { min: 8.5, max: 13.5 },
    eu_retail_lab: { min: 35, max: 80 },
  },
  V: {
    bulk_wholesale: { min: 120, max: 220 },
    eu_retail_lab: { min: 300, max: 450 },
  },
  FeV80: {
    bulk_wholesale: { min: 19, max: 24 },
    eu_retail_lab: { min: 35, max: 60 },
  },
}

export const PRICE_MATERIALS = [
  {
    symbol: 'V',
    name: 'Vanadium',
    purity: '~99%',
    form: 'Aluminothermic chunks or granules',
    basis: 'Per kg vanadium material',
    note: 'Pure metallic vanadium carries a substantial refining premium.',
  },
  {
    symbol: 'Fe',
    name: 'Iron',
    purity: '≥99%',
    form: 'Reduced powder, technical granules, or Armco-grade pieces',
    basis: 'Per kg iron material',
    note: 'Lab reagent pricing can differ substantially from bulk supply.',
  },
  {
    symbol: 'Ti',
    name: 'Titanium',
    purity: '~99–99.5%',
    form: 'Sponge, granules, or offcuts',
    basis: 'Per kg titanium material',
    note: 'Industrial sponge is commonly already around 99% purity.',
  },
  {
    symbol: 'Cr',
    name: 'Chromium',
    purity: '≥99%',
    form: 'Aluminothermic lumps or electrolytic flakes',
    basis: 'Per kg chromium material',
    note: 'Industrial grades are commonly already around 99% purity.',
  },
  {
    symbol: 'FeV80',
    name: 'Ferrovanadium 80',
    purity: '~80 wt.% V; typically 97–99% metallic purity',
    form: 'Ferrovanadium alloy',
    basis:
      'Bulk quote per kg contained V (converted ×0.80); retail quote per kg alloy.',
    note: 'Typically contains residual Al, Si, and C; not a pure single metal.',
  },
] as const

export type AlloyData = {
  length: number
  columns: Float64Array[]
}

export async function loadAlloyData(): Promise<AlloyData> {
  const response = await fetch(`${import.meta.env.BASE_URL}alloys.data`)
  if (!response.ok || !response.body) {
    throw new Error(`Could not load precalculated alloy data (${response.status}).`)
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip data decompression.')
  }
  const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(decompressed).arrayBuffer()
  const rowBytes = ROW_WIDTH * Float64Array.BYTES_PER_ELEMENT
  if (buffer.byteLength % rowBytes !== 0) {
    throw new Error('The alloy data file has an invalid size.')
  }
  const length = buffer.byteLength / rowBytes
  const view = new DataView(buffer)
  const columns = Array.from({ length: ROW_WIDTH }, () => new Float64Array(length))

  for (let row = 0; row < length; row += 1) {
    const rowOffset = row * rowBytes
    for (let column = 0; column < ROW_WIDTH; column += 1) {
      columns[column][row] = view.getFloat64(
        rowOffset + column * Float64Array.BYTES_PER_ELEMENT,
        true,
      )
    }
  }

  if (length !== 176_851) {
    throw new Error(`Expected 176,851 alloy rows but found ${length.toLocaleString()}.`)
  }

  return { length, columns }
}
