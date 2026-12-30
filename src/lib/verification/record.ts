import {AtUri} from '@atproto/syntax'

import {SLINGSHOT_SERVICE} from '#/lib/constants'
import {
  parseStatement,
  statementUri,
  type VerificationStatement,
  type VerifierRights,
} from '#/lib/verification/statement'

export type VerificationRecord = {
  subject: string
  /** The subject's handle frozen at the moment of verifying. */
  handle: string
  /** The subject's display name frozen at the moment of verifying. */
  displayName: string
  createdAt: string
}

/**
 * Reads the value of any record, or `null` when it does not exist.
 *
 * Waldmeister fork: each PDS only holds the records of its own accounts, so this
 * goes through Slingshot, which finds the issuer's (no auth required).
 */
async function fetchRecordValue(
  uri: string,
): Promise<Record<string, unknown> | null> {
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
  const {value} = (await res.json()) as {value?: Record<string, unknown>}
  return value ?? {}
}

/**
 * Reads the body of an `app.bsky.graph.verification` record, or `null` when it
 * no longer exists.
 */
export async function fetchVerificationRecord(
  uri: string,
): Promise<VerificationRecord | null> {
  const value = await fetchRecordValue(uri)
  if (!value) return null
  if (
    typeof value.subject !== 'string' ||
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

/**
 * Reads the statement that goes with a verification record, if there is one that
 * counts. See `parseStatement`.
 */
export async function fetchStatement(
  verificationUri: string,
  {subject, rights}: {subject: string; rights: VerifierRights},
): Promise<VerificationStatement | undefined> {
  const {host, rkey} = new AtUri(verificationUri)
  const value = await fetchRecordValue(statementUri(host, rkey))
  return parseStatement(value, {subject, rights, now: new Date()})
}
