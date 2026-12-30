import {AtUri} from '@atproto/syntax'

import {SLINGSHOT_SERVICE} from '#/lib/constants'

export type VerificationRecord = {
  subject: string
  /** The subject's handle frozen at the moment of verifying. */
  handle: string
  /** The subject's display name frozen at the moment of verifying. */
  displayName: string
  createdAt: string
}

/**
 * Reads the body of an `app.bsky.graph.verification` record, or `null` when it
 * no longer exists.
 *
 * Waldmeister fork: each PDS only holds the records of its own accounts, so this
 * goes through Slingshot, which finds the issuer's (no auth required).
 */
export async function fetchVerificationRecord(
  uri: string,
): Promise<VerificationRecord | null> {
  const atUri = new AtUri(uri)
  const url = new URL('/xrpc/com.atproto.repo.getRecord', SLINGSHOT_SERVICE)
  url.searchParams.set('repo', atUri.host)
  url.searchParams.set('collection', atUri.collection)
  url.searchParams.set('rkey', atUri.rkey)

  const res = await fetch(url.toString(), {
    headers: {accept: 'application/json'},
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: unknown
    } | null
    if (body?.error === 'RecordNotFound') return null
    throw new Error(`Slingshot getRecord failed: ${res.status}`)
  }

  const {value} = (await res.json()) as {
    value?: Partial<Record<keyof VerificationRecord, unknown>>
  }
  if (
    typeof value?.subject !== 'string' ||
    typeof value.handle !== 'string' ||
    typeof value.createdAt !== 'string'
  ) {
    throw new Error('Record is not a verification')
  }
  return {
    subject: value.subject,
    handle: value.handle,
    displayName: typeof value.displayName === 'string' ? value.displayName : '',
    createdAt: value.createdAt,
  }
}
