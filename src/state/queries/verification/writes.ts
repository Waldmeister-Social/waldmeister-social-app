import {TID} from '@atproto/common-web'
import {type $Typed, type Client} from '@atproto/lex'
import {
  AtUri,
  type AtUriString,
  type DatetimeString,
  type DidString,
  toDatetimeString,
} from '@atproto/syntax'

import {
  REVOCATION_COLLECTION,
  STATEMENT_COLLECTION,
  VERIFICATION_COLLECTION,
} from '#/lib/verification/const'
import {type VerificationStatement} from '#/lib/verification/statement'
import {type app, com, type eu} from '#/lexicons'
import type * as bsky from '#/types/bsky'

/** What a verifier states in the dialog. */
export type StatementInput = Omit<VerificationStatement, 'createdAt'>

export function deleteStatement(
  pdsClient: Client,
  repo: DidString,
  verificationUri: string,
) {
  return pdsClient.call(com.atproto.repo.deleteRecord, {
    repo,
    collection: STATEMENT_COLLECTION,
    rkey: new AtUri(verificationUri).rkeySafe,
  })
}

/**
 * Writes a verification and what it states about the account, both or neither,
 * in place of the issuer's earlier ones.
 *
 * The verification is an ordinary one that every app understands. The statement
 * is a record of ours under the same key.
 */
export async function writeVerification(
  pdsClient: Client,
  {
    repo,
    profile,
    statement,
    replaces,
  }: {
    repo: DidString
    profile: bsky.profile.AnyProfileView
    statement?: StatementInput
    /** URIs of the issuer's verifications of this account so far. */
    replaces: string[]
  },
): Promise<{uri: AtUriString; createdAt: DatetimeString}> {
  const createdAt = toDatetimeString(new Date())
  const rkey = TID.nextStr()
  const verification: $Typed<app.bsky.graph.verification.Main> = {
    $type: 'app.bsky.graph.verification',
    subject: profile.did,
    createdAt,
    handle: profile.handle,
    displayName: profile.displayName || '',
  }
  const writes: com.atproto.repo.applyWrites.$InputBody['writes'] = [
    {
      $type: 'com.atproto.repo.applyWrites#create',
      collection: VERIFICATION_COLLECTION,
      rkey,
      value: verification,
    },
  ]
  if (statement) {
    const value: $Typed<eu.waldmeister.graph.verification.Main> = {
      $type: 'eu.waldmeister.graph.verification',
      subject: profile.did,
      createdAt,
      kind: statement.kind,
      ...(statement.title ? {title: statement.title} : {}),
      ...(statement.reviewOn
        ? {reviewOn: statement.reviewOn as DatetimeString}
        : {}),
      ...(statement.validUntil
        ? {validUntil: statement.validUntil as DatetimeString}
        : {}),
    }
    writes.push({
      $type: 'com.atproto.repo.applyWrites#create',
      collection: STATEMENT_COLLECTION,
      rkey,
      value,
    })
  }
  for (const uri of replaces) {
    writes.push({
      $type: 'com.atproto.repo.applyWrites#delete',
      collection: VERIFICATION_COLLECTION,
      rkey: new AtUri(uri).rkeySafe,
    })
  }
  await pdsClient.call(com.atproto.repo.applyWrites, {repo, writes})
  return {
    uri: AtUri.make(repo, VERIFICATION_COLLECTION, rkey).toString(),
    createdAt,
  }
}

/** Withdraws every verification our verifiers gave the account. */
export function writeRevocation(
  pdsClient: Client,
  repo: DidString,
  subject: DidString,
) {
  const record: $Typed<eu.waldmeister.graph.revocation.Main> = {
    $type: 'eu.waldmeister.graph.revocation',
    subject,
    createdAt: toDatetimeString(new Date()),
  }
  return pdsClient.call(com.atproto.repo.putRecord, {
    repo,
    collection: REVOCATION_COLLECTION,
    rkey: subject,
    record,
  })
}

/** Lets our verifiers verify the account again. A no-op if they may already. */
export function deleteRevocation(
  pdsClient: Client,
  repo: DidString,
  subject: DidString,
) {
  return pdsClient.call(com.atproto.repo.deleteRecord, {
    repo,
    collection: REVOCATION_COLLECTION,
    rkey: subject,
  })
}
