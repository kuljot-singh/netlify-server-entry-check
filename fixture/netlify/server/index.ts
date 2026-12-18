import { readFile } from 'node:fs/promises'
const cache = new URL('../../cache/', import.meta.url)
export const config = { includedFiles: ['../../cache/*/*.json'] }
export default async function handler() {
  return new Response(await readFile(new URL('data/sample.json', cache), 'utf8'))
}
