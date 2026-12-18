import { readFile } from 'node:fs/promises'
const sample = new URL('../../cache/data/sample.json', import.meta.url)
export const config = { includedFiles: ['../../cache/*/*.json'] }
export default async function handler() {
  return new Response(await readFile(sample, 'utf8'))
}
