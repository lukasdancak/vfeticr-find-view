import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  DEFAULT_PRICES,
  ELEMENTS,
  ELEMENTS_SOURCE,
  FIELD,
  loadAlloyData,
  PRICE_MATERIALS,
  PRICE_TIERS,
} from './data'
import type { AlloyData, PriceBook, PriceRange, PriceTier } from './data'
import './App.css'

type BoundRange = { min: string; max: string }
type FilterSet = {
  vAt: BoundRange
  vec: BoundRange
  lattice: BoundRange
  ratio: BoundRange
}
type SortKey =
  | 'vAt'
  | 'feAt'
  | 'tiAt'
  | 'crAt'
  | 'vWt'
  | 'feWt'
  | 'tiWt'
  | 'crWt'
  | 'ratio'
  | 'lattice'
  | 'vec'
  | 'elementCost'
  | 'fev80Cost'

const STORAGE_KEY = 'vfeticr-price-edits-v1'
const EMPTY_FILTERS: FilterSet = {
  vAt: { min: '', max: '' },
  vec: { min: '', max: '' },
  lattice: { min: '', max: '' },
  ratio: { min: '', max: '' },
}
const DEFAULT_FILTERS: FilterSet = {
  vAt: { min: '30', max: '100' },
  vec: { min: '4.98', max: '5.3' },
  lattice: { min: '3.026', max: '3.040' },
  ratio: { min: '0', max: '90' },
}

const SORT_COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'vAt', label: 'V at.%', className: 'composition-column' },
  { key: 'feAt', label: 'Fe at.%', className: 'composition-column' },
  { key: 'tiAt', label: 'Ti at.%', className: 'composition-column' },
  { key: 'crAt', label: 'Cr at.%', className: 'composition-column' },
  { key: 'vWt', label: 'V wt.%', className: 'composition-column' },
  { key: 'feWt', label: 'Fe wt.%', className: 'composition-column' },
  { key: 'tiWt', label: 'Ti wt.%', className: 'composition-column' },
  { key: 'crWt', label: 'Cr wt.%', className: 'composition-column' },
  { key: 'ratio', label: 'V / (V + Fe)', className: 'ratio-column' },
  { key: 'lattice', label: 'Avg. a (Å)', className: 'property-column' },
  { key: 'vec', label: 'Avg. VEC', className: 'property-column' },
  { key: 'elementCost', label: 'Elemental cost', className: 'cost-column' },
  { key: 'fev80Cost', label: 'FeV80 blend cost', className: 'cost-column' },
]

const COLUMN_INDEX: Record<Exclude<SortKey, 'elementCost' | 'fev80Cost'>, number> = {
  vAt: FIELD.vAt,
  feAt: FIELD.feAt,
  tiAt: FIELD.tiAt,
  crAt: FIELD.crAt,
  vWt: FIELD.vWt,
  feWt: FIELD.feWt,
  tiWt: FIELD.tiWt,
  crWt: FIELD.crWt,
  ratio: FIELD.vRatio,
  lattice: FIELD.lattice,
  vec: FIELD.vec,
}

const VERTICES = [
  { symbol: 'V', x: -1, y: -1, z: -1, color: ELEMENTS[0].color },
  { symbol: 'Fe', x: 1, y: -1, z: 1, color: ELEMENTS[1].color },
  { symbol: 'Ti', x: -1, y: 1, z: 1, color: ELEMENTS[2].color },
  { symbol: 'Cr', x: 1, y: 1, z: -1, color: ELEMENTS[3].color },
]

const EDGES = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
] as const

const FACES = [
  [0, 1, 2],
  [0, 1, 3],
  [0, 2, 3],
  [1, 2, 3],
] as const

function isValidPriceBook(value: unknown): value is PriceBook {
  if (!value || typeof value !== 'object') return false
  return Object.keys(DEFAULT_PRICES).every((material) => {
    const materialValue = (value as Record<string, unknown>)[material]
    if (!materialValue || typeof materialValue !== 'object') return false
    return PRICE_TIERS.every(({ id }) => {
      const range = (materialValue as Record<string, unknown>)[id] as
        | Record<string, unknown>
        | undefined
      return (
        !!range &&
        typeof range.min === 'number' &&
        Number.isFinite(range.min) &&
        range.min >= 0 &&
        typeof range.max === 'number' &&
        Number.isFinite(range.max) &&
        range.max >= range.min
      )
    })
  })
}

function readPriceBook(): { prices: PriceBook; notice: string } {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return { prices: structuredClone(DEFAULT_PRICES), notice: '' }
    const parsed: unknown = JSON.parse(stored)
    if (!isValidPriceBook(parsed)) {
      return {
        prices: structuredClone(DEFAULT_PRICES),
        notice: 'Saved prices were invalid, so the built-in defaults are shown.',
      }
    }
    return { prices: parsed, notice: '' }
  } catch {
    return {
      prices: structuredClone(DEFAULT_PRICES),
      notice: 'Browser storage is unavailable; price edits may not persist.',
    }
  }
}

function priceDrafts(prices: PriceBook): Record<string, BoundRange> {
  const drafts: Record<string, BoundRange> = {}
  for (const [material, tiers] of Object.entries(prices)) {
    for (const { id } of PRICE_TIERS) {
      drafts[`${material}:${id}`] = {
        min: String(tiers[id].min),
        max: String(tiers[id].max),
      }
    }
  }
  return drafts
}

function numberBound(value: string): number | undefined {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function rangeMatches(value: number, range: BoundRange): boolean {
  if (Number.isNaN(value)) return false
  const min = numberBound(range.min)
  const max = numberBound(range.max)
  return (min === undefined || value >= min) && (max === undefined || value <= max)
}

function calculateCosts(
  columns: Float64Array[],
  row: number,
  prices: PriceBook,
  tier: PriceTier,
) {
  const fV = columns[FIELD.vWt][row] / 100
  const fFe = columns[FIELD.feWt][row] / 100
  const fTi = columns[FIELD.tiWt][row] / 100
  const fCr = columns[FIELD.crWt][row] / 100
  const cost = (fev80: boolean, bound: 'min' | 'max') => {
    const iron = prices.Fe[tier][bound]
    const titanium = prices.Ti[tier][bound]
    const chromium = prices.Cr[tier][bound]
    const vanadium = prices.V[tier][bound]
    const fev80Price =
      tier === 'bulk_wholesale'
        ? prices.FeV80[tier][bound] * 0.8
        : prices.FeV80[tier][bound]

    if (!fev80) {
      return fV * vanadium + fFe * iron + fTi * titanium + fCr * chromium
    }

    const alloyFraction = fV / 0.8
    const extraIronFraction = fFe - alloyFraction * 0.2
    return (
      alloyFraction * fev80Price +
      extraIronFraction * iron +
      fTi * titanium +
      fCr * chromium
    )
  }

  const ratio = columns[FIELD.vRatio][row]
  const fev80Applicable =
    fV > 0 && !Number.isNaN(ratio) && ratio < 0.8 && fFe >= fV * 0.25

  return {
    elemental: { min: cost(false, 'min'), max: cost(false, 'max') },
    fev80: fev80Applicable
      ? { min: cost(true, 'min'), max: cost(true, 'max') }
      : null,
  }
}

function formatPriceRange(range: PriceRange | null): string {
  if (!range) return 'N/A'
  const formatter = new Intl.NumberFormat('en-IE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `€${formatter.format(range.min)}–${formatter.format(range.max)}`
}

function valueForSort(
  key: SortKey,
  row: number,
  columns: Float64Array[],
  prices: PriceBook,
  tier: PriceTier,
): number {
  if (key === 'elementCost' || key === 'fev80Cost') {
    const costs = calculateCosts(columns, row, prices, tier)
    return key === 'elementCost'
      ? costs.elemental.min
      : (costs.fev80?.min ?? Number.POSITIVE_INFINITY)
  }
  return columns[COLUMN_INDEX[key]][row]
}

function createProjector(
  yaw: number,
  pitch: number,
  zoom: number,
  panX: number,
  panY: number,
) {
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  return (point: { x: number; y: number; z: number }) => {
    const x = point.x * cosYaw - point.z * sinYaw
    const z1 = point.x * sinYaw + point.z * cosYaw
    const y = point.y * cosPitch - z1 * sinPitch
    const z = point.y * sinPitch + z1 * cosPitch
    const scale = (140 * zoom) / (3.4 - z * 0.34)
    return { x: 400 + panX + x * scale, y: 250 + panY - y * scale, depth: z }
  }
}

function CompositionPlot({
  data,
  rows,
}: {
  data: AlloyData
  rows: number[]
}) {
  const plotRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [yaw, setYaw] = useState(-0.56)
  const [pitch, setPitch] = useState(0.42)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [pickedRows, setPickedRows] = useState<number[]>([])
  const [pickedIndex, setPickedIndex] = useState(0)
  const drag = useRef<{
    id: number
    x: number
    y: number
    mode: 'rotate' | 'pan'
    moved: boolean
  } | null>(null)

  const project = useMemo(
    () => createProjector(yaw, pitch, zoom, pan.x, pan.y),
    [yaw, pitch, zoom, pan],
  )

  const projectedVertices = useMemo(() => VERTICES.map(project), [project])

  const projectedRows = useMemo(
    () =>
      rows
        .map((row) => {
          const point = {
            x:
              (data.columns[FIELD.vAt][row] * VERTICES[0].x +
                data.columns[FIELD.feAt][row] * VERTICES[1].x +
                data.columns[FIELD.tiAt][row] * VERTICES[2].x +
                data.columns[FIELD.crAt][row] * VERTICES[3].x) /
              100,
            y:
              (data.columns[FIELD.vAt][row] * VERTICES[0].y +
                data.columns[FIELD.feAt][row] * VERTICES[1].y +
                data.columns[FIELD.tiAt][row] * VERTICES[2].y +
                data.columns[FIELD.crAt][row] * VERTICES[3].y) /
              100,
            z:
              (data.columns[FIELD.vAt][row] * VERTICES[0].z +
                data.columns[FIELD.feAt][row] * VERTICES[1].z +
                data.columns[FIELD.tiAt][row] * VERTICES[2].z +
                data.columns[FIELD.crAt][row] * VERTICES[3].z) /
              100,
          }
          return {
            row,
            ...project(point),
            ratio: data.columns[FIELD.vRatio][row],
          }
        }),
    [data, rows, project],
  )

  useEffect(() => {
    const plot = plotRef.current
    if (!plot) return

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      event.stopPropagation()
      setZoom((value) =>
        Math.max(0.5, Math.min(64, value * (event.deltaY < 0 ? 1.15 : 1 / 1.15))),
      )
    }

    plot.addEventListener('wheel', handleWheel, { passive: false })
    return () => plot.removeEventListener('wheel', handleWheel)
  }, [])

  const projectedFaces = FACES.map((face) => ({
    points: face.map((index) => projectedVertices[index]),
    depth:
      face.reduce<number>((sum, index) => sum + projectedVertices[index].depth, 0) / 3,
  })).sort((a, b) => a.depth - b.depth)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const draw = () => {
      const bounds = canvas.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      const pixelRatio = window.devicePixelRatio || 1
      canvas.width = Math.round(bounds.width * pixelRatio)
      canvas.height = Math.round(bounds.height * pixelRatio)
      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(
        (bounds.width / 800) * pixelRatio,
        0,
        0,
        (bounds.height / 500) * pixelRatio,
        0,
        0,
      )
      context.clearRect(0, 0, 800, 500)

      for (const point of projectedRows) {
        if (point.x < -5 || point.x > 805 || point.y < -5 || point.y > 505) continue
        context.beginPath()
        context.arc(point.x, point.y, 2.25, 0, Math.PI * 2)
        context.fillStyle = Number.isNaN(point.ratio)
          ? 'rgba(217, 212, 200, .78)'
          : `hsla(${188 - point.ratio * 145}, 78%, 63%, .78)`
        context.fill()
      }

      const row = pickedRows[pickedIndex]
      const selected = projectedRows.find((point) => point.row === row)
      if (selected && selected.x >= 0 && selected.x <= 800 && selected.y >= 0 && selected.y <= 500) {
        context.beginPath()
        context.arc(selected.x, selected.y, 7, 0, Math.PI * 2)
        context.strokeStyle = '#fff7df'
        context.lineWidth = 2
        context.stroke()
      }
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [projectedRows, pickedRows, pickedIndex])

  const changePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== event.pointerId) return
    const deltaX = event.clientX - drag.current.x
    const deltaY = event.clientY - drag.current.y
    if (Math.abs(deltaX) + Math.abs(deltaY) > 2) drag.current.moved = true
    drag.current = { ...drag.current, x: event.clientX, y: event.clientY }
    if (drag.current.mode === 'pan') {
      const { width, height } = event.currentTarget.getBoundingClientRect()
      if (!width || !height) return
      const panDeltaX = (deltaX * 800) / width
      const panDeltaY = (deltaY * 500) / height
      setPan((current) => ({
        x: current.x + panDeltaX,
        y: current.y + panDeltaY,
      }))
    } else {
      setYaw((current) => current + deltaX * 0.008)
      setPitch((current) => Math.max(-1.3, Math.min(1.3, current + deltaY * 0.008)))
    }
  }

  const pointAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * 800,
      y: ((event.clientY - bounds.top) / bounds.height) * 500,
    }
  }

  const pickAtPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.moved) return
    const point = pointAt(event)
    const candidates: { row: number; distance: number }[] = []
    for (const candidate of projectedRows) {
      const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y)
      if (distance <= 9) candidates.push({ row: candidate.row, distance })
    }
    candidates.sort((a, b) => a.distance - b.distance || a.row - b.row)
    setPickedRows(candidates.slice(0, 100).map((candidate) => candidate.row))
    setPickedIndex(0)
  }

  const pickedRow = pickedRows[pickedIndex] ?? null
  const selectedPoint = projectedRows.find((point) => point.row === pickedRow)
  const selectedRow = selectedPoint?.row ?? null
  const selectedValues =
    selectedRow === null
      ? null
      : {
          v: data.columns[FIELD.vAt][selectedRow],
          fe: data.columns[FIELD.feAt][selectedRow],
          ti: data.columns[FIELD.tiAt][selectedRow],
          cr: data.columns[FIELD.crAt][selectedRow],
          ratio: data.columns[FIELD.vRatio][selectedRow],
          lattice: data.columns[FIELD.lattice][selectedRow],
          vec: data.columns[FIELD.vec][selectedRow],
        }

  return (
    <section className="plot-card" id="phase-space" aria-labelledby="plot-title">
      <div className="section-heading plot-heading">
        <div>
          <p className="eyebrow">Composition map</p>
          <h2 id="plot-title">Quaternary phase space</h2>
          <p className="section-copy">
            All {rows.length.toLocaleString()} filtered alloys are plotted across every page. Drag to rotate,
            shift-drag to pan, Ctrl + scroll to zoom (up to 64×), and click a point to inspect its composition.
          </p>
        </div>
        <div className="plot-tools" aria-label="Plot controls">
          <button type="button" aria-label="Rotate left" onClick={() => setYaw((value) => value - 0.18)}>
            ↶
          </button>
          <button type="button" aria-label="Rotate right" onClick={() => setYaw((value) => value + 0.18)}>
            ↷
          </button>
          <button type="button" aria-label="Tilt up" onClick={() => setPitch((value) => Math.max(-1.3, value - 0.16))}>
            ↑
          </button>
          <button type="button" aria-label="Tilt down" onClick={() => setPitch((value) => Math.min(1.3, value + 0.16))}>
            ↓
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.5, value / 1.35))}>
            −
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(64, value * 1.35))}>
            +
          </button>
          <button type="button" aria-label="Pan left" onClick={() => setPan((value) => ({ ...value, x: value.x - 45 }))}>←</button>
          <button type="button" aria-label="Pan right" onClick={() => setPan((value) => ({ ...value, x: value.x + 45 }))}>→</button>
          <button type="button" aria-label="Pan up" onClick={() => setPan((value) => ({ ...value, y: value.y - 45 }))}>↑</button>
          <button type="button" aria-label="Pan down" onClick={() => setPan((value) => ({ ...value, y: value.y + 45 }))}>↓</button>
          <span className="zoom-level">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="reset-view"
            onClick={() => {
              setYaw(-0.56)
              setPitch(0.42)
              setZoom(1)
              setPan({ x: 0, y: 0 })
              setPickedRows([])
              setPickedIndex(0)
            }}
          >
            Reset view
          </button>
        </div>
      </div>

      <div
        ref={plotRef}
        className="plot-canvas"
        onPointerDown={(event) => {
          const mode = event.shiftKey || event.button === 1 ? 'pan' : 'rotate'
          drag.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            mode,
            moved: false,
          }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={changePointer}
        onPointerUp={(event) => {
          if (drag.current?.id !== event.pointerId) return
          if (!drag.current.moved) pickAtPointer(event)
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        role="group"
        aria-label="Interactive composition tetrahedron. Click points to inspect alloy compositions."
      >
        <svg
          className="plot-grid"
          viewBox="0 0 800 500"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="plotGlow">
              <stop offset="0%" stopColor="#92dac1" stopOpacity=".16" />
              <stop offset="100%" stopColor="#92dac1" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="400" cy="252" rx="310" ry="210" fill="url(#plotGlow)" />
          {projectedFaces.map((face, index) => (
            <polygon
              key={`face-${index}`}
              points={face.points.map((point) => `${point.x},${point.y}`).join(' ')}
              className={`tetra-face tetra-face-${index}`}
            />
          ))}
          {EDGES.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={projectedVertices[a].x}
              y1={projectedVertices[a].y}
              x2={projectedVertices[b].x}
              y2={projectedVertices[b].y}
              className="tetra-edge"
            />
          ))}
        </svg>
        <canvas ref={canvasRef} className="plot-points" aria-hidden="true" />
        <svg className="plot-labels" viewBox="0 0 800 500" aria-hidden="true">
          {selectedPoint && (
            <circle
              cx={selectedPoint.x}
              cy={selectedPoint.y}
              r="8"
              className="selected-point-ring"
            />
          )}
          {VERTICES.map((vertex, index) => {
            const point = projectedVertices[index]
            const dx = point.x < 400 ? -18 : 18
            const dy = point.y < 250 ? -13 : 24
            return (
              <g key={vertex.symbol}>
                <circle cx={point.x} cy={point.y} r="5" fill={vertex.color} />
                <text x={point.x + dx} y={point.y + dy} className="vertex-label">
                  {vertex.symbol}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="plot-caption">
        <div className="plot-legend">
          <span className="legend-dot"></span>
          {rows.length.toLocaleString()} filtered points · all pages
        </div>
        {selectedValues ? (
          <p className="point-details" aria-live="polite">
            <strong>V {selectedValues.v}% · Fe {selectedValues.fe}% · Ti {selectedValues.ti}% · Cr{' '}
            {selectedValues.cr}%</strong>
            <span>
              V/(V+Fe): {Number.isNaN(selectedValues.ratio) ? 'N/A' : `${(selectedValues.ratio * 100).toFixed(1)}%`}
              {' · '}ā {selectedValues.lattice.toFixed(4)} Å
              {' · '}VEC {selectedValues.vec.toFixed(2)}
            </span>
            {pickedRows.length > 1 && (
              <span className="point-cycle">
                {pickedIndex + 1} of {pickedRows.length} nearby points
                <button
                  type="button"
                  onClick={() =>
                    setPickedIndex((value) => (value + pickedRows.length - 1) % pickedRows.length)
                  }
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPickedIndex((value) => (value + 1) % pickedRows.length)}
                >
                  Next
                </button>
              </span>
            )}
          </p>
        ) : (
          <p className="plot-hint">Click a point to select it and show its composition.</p>
        )}
      </div>
    </section>
  )
}

function App() {
  const [data, setData] = useState<AlloyData | null>(null)
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [filters, setFilters] = useState<FilterSet>(DEFAULT_FILTERS)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(1000)
  const [sortKey, setSortKey] = useState<SortKey>('vAt')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [tier, setTier] = useState<PriceTier>('bulk_wholesale')
  const [initialPriceState] = useState(readPriceBook)
  const [prices, setPrices] = useState<PriceBook>(initialPriceState.prices)
  const [storageNotice, setStorageNotice] = useState(initialPriceState.notice)
  const [drafts, setDrafts] = useState(() => priceDrafts(initialPriceState.prices))
  const [priceErrors, setPriceErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    loadAlloyData()
      .then((loaded) => {
        if (active) setData(loaded)
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof Error ? error.message : 'Unknown data-loading error.')
      })
    return () => {
      active = false
    }
  }, [loadAttempt])

  const commitPrices = (next: PriceBook) => {
    setPrices(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setStorageNotice('')
    } catch {
      setStorageNotice('Could not save prices in this browser. Current edits remain active until you leave.')
    }
  }

  const filteredRows = useMemo(() => {
    if (!data) return []
    const rows: number[] = []
    const columns = data.columns

    for (let row = 0; row < data.length; row += 1) {
      const ratio = columns[FIELD.vRatio][row]
      if (
        rangeMatches(columns[FIELD.vAt][row], filters.vAt) &&
        rangeMatches(columns[FIELD.vec][row], filters.vec) &&
        rangeMatches(columns[FIELD.lattice][row], filters.lattice) &&
        (filters.ratio.min === '' && filters.ratio.max === ''
          ? true
          : rangeMatches(ratio, {
              min: filters.ratio.min
                ? String(Number(filters.ratio.min) / 100)
                : '',
              max: filters.ratio.max
                ? String(Number(filters.ratio.max) / 100)
                : '',
            }))
      ) {
        rows.push(row)
      }
    }

    rows.sort((a, b) => {
      const difference =
        valueForSort(sortKey, a, columns, prices, tier) -
        valueForSort(sortKey, b, columns, prices, tier)
      return difference === 0
        ? a - b
        : difference * (sortDirection === 'asc' ? 1 : -1)
    })
    return rows
  }, [data, filters, prices, sortDirection, sortKey, tier])

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const visibleRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize)

  const updateFilter = (key: keyof FilterSet, bound: keyof BoundRange, value: string) => {
    setFilters((current) => ({
      ...current,
      [key]: { ...current[key], [bound]: value },
    }))
    setPage(0)
  }

  const updatePriceDraft = (
    material: string,
    priceTier: PriceTier,
    bound: keyof BoundRange,
    value: string,
  ) => {
    const key = `${material}:${priceTier}`
    const nextDraft = { ...drafts[key], [bound]: value }
    setDrafts((current) => ({ ...current, [key]: nextDraft }))

    const min = Number(nextDraft.min)
    const max = Number(nextDraft.max)
    let error = ''
    if (nextDraft.min.trim() === '' || nextDraft.max.trim() === '') {
      error = 'Enter both ends of the price range.'
    } else if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < 0) {
      error = 'Prices must be finite, nonnegative numbers.'
    } else if (min > max) {
      error = 'Minimum price must not exceed maximum price.'
    }
    setPriceErrors((current) => ({ ...current, [key]: error }))
    if (error) return

    commitPrices({
      ...prices,
      [material]: {
        ...prices[material],
        [priceTier]: { min, max },
      },
    })
  }

  const resetOnePrice = (material: string, priceTier: PriceTier) => {
    const next = {
      ...prices,
      [material]: {
        ...prices[material],
        [priceTier]: { ...DEFAULT_PRICES[material][priceTier] },
      },
    }
    commitPrices(next)
    setDrafts(priceDrafts(next))
    setPriceErrors((current) => ({ ...current, [`${material}:${priceTier}`]: '' }))
  }

  const resetAllPrices = () => {
    const next = structuredClone(DEFAULT_PRICES)
    commitPrices(next)
    setDrafts(priceDrafts(next))
    setPriceErrors({})
  }

  const chooseSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDirection('asc')
    }
  }

  const totalCount = data?.length ?? 0
  const totalCountLabel = totalCount.toLocaleString()

  if (!data) {
    return (
      <main className="app-shell loading-shell">
        <header className="brand-lockup">
          <span className="brand-mark">V</span>
          <span>VFeTiCr Alloy Atlas</span>
        </header>
        <section className="loading-card" aria-live="polite">
          <span className="loading-orbit" aria-hidden="true"></span>
          <p className="eyebrow">Quaternary materials explorer</p>
          <h1>{loadError ? 'Data could not be loaded' : 'Preparing the composition space'}</h1>
          <p>
            {loadError ||
              'Loading and validating the precalculated V–Fe–Ti–Cr dataset. This first load may take a moment.'}
          </p>
          {loadError && (
            <button type="button" className="button button-primary"             onClick={() => {
              setLoadError('')
              setLoadAttempt((value) => value + 1)
            }}>
              Retry loading data
            </button>
          )}
        </section>
        <footer className="site-footer">V · Fe · Ti · Cr / materials design workspace</footer>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#top" aria-label="VFeTiCr Alloy Atlas home">
          <span className="brand-mark">V</span>
          <span>VFeTiCr Alloy Atlas</span>
          <span className="brand-divider">/</span>
          <span className="brand-context">Materials explorer</span>
        </a>
        <nav className="top-nav" aria-label="Main navigation">
          <a href="#reference">Reference</a>
          <a href="#prices">Prices</a>
          <a href="#phase-space">Phase space</a>
          <a href="#compositions">Compositions</a>
        </nav>
      </header>

      <section className="hero-section" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot"></span> V · Fe · Ti · Cr / 4-component system</p>
          <h1>Find your alloy<br /><em>in the composition space.</em></h1>
          <p className="hero-description">
            Explore every integer atomic composition, compare elemental and ferrovanadium feedstock costs, and
            narrow the field by properties that matter.
          </p>
          <a className="button button-primary" href="#compositions">
            Explore compositions <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="orbital orbital-one"></div>
          <div className="orbital orbital-two"></div>
          <div className="hero-core">VFeTiCr</div>
          <span className="orbit-tag tag-v">V · 23</span>
          <span className="orbit-tag tag-fe">Fe · 26</span>
          <span className="orbit-tag tag-ti">Ti · 22</span>
          <span className="orbit-tag tag-cr">Cr · 24</span>
        </div>
        <div className="hero-footnote">
          <span>COMPLETE INTEGER COMPOSITION GRID</span>
          <strong>{totalCountLabel} <small>unique alloys</small></strong>
        </div>
      </section>

      <section className="reference-section" id="reference">
        <div className="section-heading">
          <div>
            <p className="eyebrow">01 / Element data</p>
            <h2>Reference properties</h2>
            <p className="section-copy">
              Elemental values used for composition averages and atomic-to-weight conversion.
            </p>
          </div>
          <a className="source-link" href={ELEMENTS_SOURCE} target="_blank" rel="noreferrer">
            Atomic weights: CIAAW 2024 ↗
          </a>
        </div>
        <div className="reference-grid">
          {ELEMENTS.map((element) => (
            <article className="reference-card" key={element.symbol}>
              <div className="reference-card-top">
                <span className={`element-chip chip-${element.symbol.toLowerCase()}`}>{element.symbol}</span>
                <span className="structure-tag">{element.structure}</span>
              </div>
              <h3>{element.name}</h3>
              <dl>
                <div><dt>Atomic mass</dt><dd>{element.atomicMass} <small>g/mol</small></dd></div>
                <div><dt>Lattice parameter a</dt><dd>{element.lattice.toFixed(3)} <small>Å</small></dd></div>
                <div><dt>Valence electron concentration</dt><dd>{element.vec} <small>electrons / atom</small></dd></div>
              </dl>
              {element.symbol === 'Ti' && (
                <p className="reference-note">β-Ti room-temperature extrapolation; reported 3.31–3.32 Å at 900 °C.</p>
              )}
            </article>
          ))}
        </div>
        <p className="method-note">
          The displayed average lattice parameter is an atomic-fraction-weighted estimate from elemental
          reference values; it is not a measured lattice parameter for a synthesized alloy. Atomic weights
          are CIAAW standard atomic weights (2024); lattice parameter and VEC values are the supplied reference data.
        </p>
      </section>

      <section className="price-section" id="prices">
        <div className="section-heading">
          <div>
            <p className="eyebrow">02 / Feedstock economics</p>
            <h2>Material price guide</h2>
            <p className="section-copy">
              Indicative 99% technical-grade ranges. Edit them for your own sourcing scenario.
            </p>
          </div>
          <div className="tier-select-wrap">
            <label htmlFor="cost-tier">Cost estimate tier</label>
            <select id="cost-tier" value={tier} onChange={(event) => setTier(event.target.value as PriceTier)}>
              {PRICE_TIERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </div>
        </div>

        {storageNotice && <p className="notice" role="status">{storageNotice}</p>}

        <div className="price-table-wrap">
          <table className="price-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Purity / form</th>
                {PRICE_TIERS.map(({ id, label }) => <th key={id}>{label}<small>EUR / kg</small></th>)}
                <th>Basis / notes</th>
              </tr>
            </thead>
            <tbody>
              {PRICE_MATERIALS.map((material) => (
                <tr key={material.symbol}>
                  <th scope="row">
                    <span className={`element-chip chip-${material.symbol.toLowerCase()}`}>{material.symbol}</span>
                    <strong>{material.name}</strong>
                  </th>
                  <td className="material-description">
                    <strong>{material.purity}</strong>
                    <span>{material.form}</span>
                  </td>
                  {PRICE_TIERS.map(({ id }) => {
                    const key = `${material.symbol}:${id}`
                    const draft = drafts[key]
                    return (
                      <td className="price-input-cell" key={id}>
                        <div className="price-edit">
                          <label>
                            <span className="sr-only">{material.name} {id} minimum price in EUR per kg</span>
                            <span>€</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={draft?.min ?? ''}
                              onChange={(event) => updatePriceDraft(material.symbol, id, 'min', event.target.value)}
                            />
                          </label>
                          <span className="range-dash">–</span>
                          <label>
                            <span className="sr-only">{material.name} {id} maximum price in EUR per kg</span>
                            <span>€</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={draft?.max ?? ''}
                              onChange={(event) => updatePriceDraft(material.symbol, id, 'max', event.target.value)}
                            />
                          </label>
                        </div>
                        {priceErrors[key] && <span className="input-error" role="alert">{priceErrors[key]}</span>}
                        <button type="button" className="reset-price" onClick={() => resetOnePrice(material.symbol, id)}>
                          Reset range
                        </button>
                      </td>
                    )
                  })}
                  <td className="price-notes">
                    <span>{material.basis}</span>
                    <small>{material.note}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="price-footer">
          <p>
            FeV80 bulk is quoted per kilogram of contained vanadium and is converted to an effective alloy price
            using its 80 wt.% V content. Retail is interpreted as per kilogram of alloy. Cost estimates assume
            100% material yield and exclude processing, shipping, and taxes.
          </p>
          <button type="button" className="button button-subtle" onClick={resetAllPrices}>
            Restore all defaults
          </button>
        </div>
      </section>

      <CompositionPlot data={data} rows={filteredRows} />

      <section className="workspace-section" id="compositions">
        <div className="section-heading">
          <div>
            <p className="eyebrow">04 / Alloy dataset</p>
            <h2>Composition explorer</h2>
            <p className="section-copy">
              Filter the complete integer composition grid and inspect the matching compositions in the table.
            </p>
          </div>
          <div className="result-stat">
            <strong>{filteredRows.length.toLocaleString()}</strong>
            <span>matching compositions</span>
          </div>
        </div>

        <section className="filter-panel" aria-labelledby="filter-title">
          <div className="panel-title-row">
            <div>
              <h3 id="filter-title">Narrow the composition space</h3>
              <p>Inclusive property ranges · clear a field to remove that bound</p>
            </div>
            <div className="panel-actions">
              <button
                type="button"
                className="button button-subtle"
                onClick={() => {
                  setFilters(EMPTY_FILTERS)
                  setPage(0)
                }}
              >
                Clear filters
              </button>
              <button
                type="button"
                className="button button-subtle"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS)
                  setPage(0)
                }}
              >
                Restore defaults
              </button>
            </div>
          </div>
          <details className="filter-explanation">
            <summary>See explanation of default values</summary>
            <div className="filter-explanation-content">
              <h4>Default Filter Settings</h4>
              <p>
                Default ranges reflect literature targets for V–Fe–Ti–Cr hydrogen storage alloys, widened
                slightly with screening buffers:
              </p>
              <ul>
                <li>
                  <strong>V (30–100 at.%):</strong> Maintains a primary BCC phase and suppresses secondary
                  phase growth typically seen below 30–40 at.% V.
                </li>
                <li>
                  <strong>Average VEC (4.98–5.30 e⁻/atom):</strong> Buffered around the reported optimal
                  sorption window (~5.03–5.13, up to 5.25).
                </li>
                <li>
                  <strong>Average Lattice Parameter (3.026–3.040 Å):</strong> Buffered around reported
                  thresholds for high absorption (&gt;3.030 Å) and peak desorption (~3.036 Å).
                </li>
                <li>
                  <strong>V / (V + Fe) (0–90 wt.%):</strong> Accommodates cost-effective synthesis using
                  commercial FeV80 (~80 wt.% V nominal) while allowing a buffer for blends supplemented with
                  pure vanadium.
                </li>
              </ul>
              <a className="read-more-link" href={`${import.meta.env.BASE_URL}default-filter-rationale/`}>
                Read more
              </a>
            </div>
          </details>
          <div className="filter-grid">
            <FilterControl
              label="Vanadium atomic percentage"
              unit="at.%"
              range={filters.vAt}
              min={30}
              max={100}
              step={1}
              onChange={(bound, value) => updateFilter('vAt', bound, value)}
            />
            <FilterControl
              label="Average VEC"
              unit="electrons / atom"
              range={filters.vec}
              min={4}
              max={8}
              step={0.01}
              onChange={(bound, value) => updateFilter('vec', bound, value)}
            />
            <FilterControl
              label="Average lattice parameter"
              unit="Å"
              description="Zoom the map with Ctrl + scroll (up to 64×). Set composition filters and browse results in the section below."
              range={filters.lattice}
              min={2.866}
              max={3.27}
              step={0.001}
              onChange={(bound, value) => updateFilter('lattice', bound, value)}
            />
            <FilterControl
              label="V / (V + Fe) by weight"
              unit="%"
              range={filters.ratio}
              min={0}
              max={100}
              step={0.1}
              onChange={(bound, value) => updateFilter('ratio', bound, value)}
            />
          </div>
        </section>

        <div className="table-controls">
          <div className="table-summary">
            <span className="table-summary-dot"></span>
            <span>
              Showing <strong>{filteredRows.length === 0 ? 0 : (safePage * pageSize + 1).toLocaleString()}–{Math.min(
                (safePage + 1) * pageSize,
                filteredRows.length,
              ).toLocaleString()}</strong> of <strong>{filteredRows.length.toLocaleString()}</strong>
            </span>
          </div>
          <label className="page-size-control">
            Rows per page
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value))
                setPage(0)
              }}
            >
              <option value={100}>100</option>
              <option value={250}>250</option>
              <option value={500}>500</option>
              <option value={1000}>1,000</option>
            </select>
          </label>
        </div>

        <div className="table-scroll" role="region" aria-label="Filtered alloy compositions" tabIndex={0}>
          <table className="composition-table">
            <thead>
              <tr>
                {SORT_COLUMNS.map((column) => (
                  <th key={column.key} className={column.className} aria-sort={
                    sortKey === column.key
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }>
                    <button type="button" onClick={() => chooseSort(column.key)}>
                      {column.label}
                      <span className="sort-indicator" aria-hidden="true">
                        {sortKey === column.key ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const columns = data.columns
                const ratio = columns[FIELD.vRatio][row]
                const costs = calculateCosts(columns, row, prices, tier)
                return (
                  <tr key={row}>
                    <td>{columns[FIELD.vAt][row].toFixed(0)}</td>
                    <td>{columns[FIELD.feAt][row].toFixed(0)}</td>
                    <td>{columns[FIELD.tiAt][row].toFixed(0)}</td>
                    <td>{columns[FIELD.crAt][row].toFixed(0)}</td>
                    <td>{columns[FIELD.vWt][row].toFixed(2)}</td>
                    <td>{columns[FIELD.feWt][row].toFixed(2)}</td>
                    <td>{columns[FIELD.tiWt][row].toFixed(2)}</td>
                    <td>{columns[FIELD.crWt][row].toFixed(2)}</td>
                    <td>{Number.isNaN(ratio) ? 'N/A' : `${(ratio * 100).toFixed(1)}%`}</td>
                    <td>{columns[FIELD.lattice][row].toFixed(4)}</td>
                    <td>{columns[FIELD.vec][row].toFixed(2)}</td>
                    <td className="cost-cell">{formatPriceRange(costs.elemental)}</td>
                    <td className={costs.fev80 ? 'cost-cell cost-highlight' : 'cost-cell'}>
                      {formatPriceRange(costs.fev80)}
                    </td>
                  </tr>
                )
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={SORT_COLUMNS.length} className="empty-state">
                    No alloys match these ranges. Widen a filter or clear all filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <span>Page {safePage + 1} of {pageCount.toLocaleString()}</span>
          <div>
            <button
              type="button"
              className="button button-subtle"
              disabled={safePage === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
            >
              ← Previous
            </button>
            <button
              type="button"
              className="button button-subtle"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
            >
              Next →
            </button>
          </div>
        </div>

      </section>

      <footer className="site-footer">
        <span>VFETICR ALLOY ATLAS / COMPOSITION EXPLORER</span>
        <span>{totalCountLabel} PRECALCULATED COMPOSITIONS</span>
      </footer>
    </main>
  )
}

function FilterControl({
  label,
  unit,
  description,
  range,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  unit: string
  description?: string
  range: BoundRange
  min: number
  max: number
  step: number
  onChange: (bound: keyof BoundRange, value: string) => void
}) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return (
    <fieldset className="filter-control">
      <legend>{label}</legend>
      <span className="filter-unit">{unit}</span>
      {description && <span className="filter-description">{description}</span>}
      <div className="filter-inputs">
        <label>
          <span>Min</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            id={`${id}-min`}
            value={range.min}
            placeholder="Any"
            onChange={(event) => onChange('min', event.target.value)}
          />
        </label>
        <span className="range-dash">—</span>
        <label>
          <span>Max</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            id={`${id}-max`}
            value={range.max}
            placeholder="Any"
            onChange={(event) => onChange('max', event.target.value)}
          />
        </label>
      </div>
    </fieldset>
  )
}

export default App
