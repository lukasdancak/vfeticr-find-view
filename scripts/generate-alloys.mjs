import { mkdir, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const elements = [
  { mass: 50.9415, lattice: 3.024, vec: 5 },
  { mass: 55.845, lattice: 2.866, vec: 8 },
  { mass: 47.867, lattice: 3.27, vec: 4 },
  { mass: 51.9961, lattice: 2.884, vec: 6 },
]

const expectedRows = 176_851
const rowWidth = 11
const rowBytes = rowWidth * Float64Array.BYTES_PER_ELEMENT
const output = Buffer.allocUnsafe(expectedRows * rowBytes)
let row = 0

for (let v = 0; v <= 100; v += 1) {
  for (let fe = 0; fe <= 100 - v; fe += 1) {
    for (let ti = 0; ti <= 100 - v - fe; ti += 1) {
      const cr = 100 - v - fe - ti
      const atomic = [v, fe, ti, cr]
      const massParts = atomic.map((amount, index) => amount * elements[index].mass)
      const totalMass = massParts.reduce((sum, part) => sum + part, 0)
      const weight = massParts.map((part) => (part / totalMass) * 100)
      const vFeTotal = weight[0] + weight[1]
      const ratio = vFeTotal === 0 ? Number.NaN : weight[0] / vFeTotal
      const lattice = atomic.reduce(
        (sum, amount, index) => sum + (amount / 100) * elements[index].lattice,
        0,
      )
      const vec = atomic.reduce(
        (sum, amount, index) => sum + (amount / 100) * elements[index].vec,
        0,
      )
      if (atomic.some((amount) => !Number.isInteger(amount) || amount < 0) || atomic.reduce((sum, amount) => sum + amount, 0) !== 100) {
        throw new Error(`Invalid atomic composition at generated row ${row}.`)
      }
      if (Math.abs(weight.reduce((sum, amount) => sum + amount, 0) - 100) > 1e-10) {
        throw new Error(`Weight percentages do not sum to 100 at generated row ${row}.`)
      }
      if (vFeTotal === 0 ? !Number.isNaN(ratio) : Math.abs(ratio - weight[0] / vFeTotal) > 1e-12) {
        throw new Error(`Invalid V/(V+Fe) ratio at generated row ${row}.`)
      }
      if (!Number.isFinite(lattice) || !Number.isFinite(vec)) {
        throw new Error(`Invalid average property at generated row ${row}.`)
      }
      const values = [...atomic, ...weight, ratio, lattice, vec]
      const offset = row * rowBytes
      for (let column = 0; column < rowWidth; column += 1) {
        output.writeDoubleLE(values[column], offset + column * 8)
      }
      row += 1
    }
  }
}

if (row !== expectedRows) {
  throw new Error(`Generated ${row} rows; expected ${expectedRows}.`)
}

const publicDirectory = new URL('../public/', import.meta.url)
await mkdir(publicDirectory, { recursive: true })
const compressed = gzipSync(output, { level: 9 })
await writeFile(new URL('../public/alloys.data', import.meta.url), compressed)
console.log(
  `Generated ${row.toLocaleString()} alloy rows (${(compressed.byteLength / 1024 / 1024).toFixed(2)} MiB compressed).`,
)
