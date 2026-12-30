import {resolveDidAndPds} from '#/state/session/resolve-pds'

const PAGE_SIZE = 100
/** Bounds a repo that never stops paging. */
const MAX_PAGES = 50

export type RepoRecord = {uri: string; rkey: string; value: unknown}

async function listCollection(
  pds: string,
  repo: string,
  collection: string,
): Promise<RepoRecord[]> {
  const out: RepoRecord[] = []
  let cursor: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL('/xrpc/com.atproto.repo.listRecords', pds)
    url.searchParams.set('repo', repo)
    url.searchParams.set('collection', collection)
    url.searchParams.set('limit', String(PAGE_SIZE))
    if (cursor) url.searchParams.set('cursor', cursor)
    const res = await fetch(url.toString(), {
      headers: {accept: 'application/json'},
    })
    if (!res.ok) throw new Error(`listRecords ${res.status} for ${repo}`)
    const json = (await res.json()) as {
      records?: {uri: string; value: unknown}[]
      cursor?: string
    }
    const records = json.records ?? []
    for (const {uri, value} of records) {
      out.push({uri, value, rkey: uri.slice(uri.lastIndexOf('/') + 1)})
    }
    if (!json.cursor || records.length === 0) break
    cursor = json.cursor
  }
  return out
}

/**
 * Lists all records of an account in each of the given collections, straight
 * from its PDS, so even those written a moment ago are there.
 */
export async function listRepoRecords(
  repo: string,
  collections: string[],
): Promise<RepoRecord[][]> {
  const {pds} = await resolveDidAndPds(repo)
  return Promise.all(collections.map(c => listCollection(pds, repo, c)))
}
