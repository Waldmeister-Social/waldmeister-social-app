import {STATEMENT_COLLECTION, VERIFICATION_COLLECTION} from './const'
import {matchesVerifiedNames, type VerifiedNames} from './names'
import {listRepoRecords} from './repo'
import {
  type IssuedStatement,
  mayState,
  parseStatement,
  type ResolvedStatement,
  resolveStatements,
  type VerificationStatement,
  type VerifierRights,
} from './statement'

/** A verification as found in its issuer's repo. */
export type IssuedVerification = {
  issuer: string
  uri: string
  subject: string
  names: VerifiedNames
  createdAt: string
  statement?: IssuedStatement
}

/**
 * - `renamed`: verified under other names, so the mark is gone.
 * - `disputed`: verifiers disagree on what the account is.
 * - `due`: someone meant to look at it again by now.
 */
export type QueueReason = 'renamed' | 'disputed' | 'due'

export type Opinion = Pick<VerificationStatement, 'kind' | 'title'>

export type QueueItem = {
  subject: string
  /** URIs of the viewer's own verifications of the account. */
  mine: string[]
  reason: QueueReason
  /** What the account was verified as. */
  statement: ResolvedStatement
  /** Each different thing that is stated about it, for `disputed`. */
  opinions?: Opinion[]
  /** The names it was verified under, for `renamed`. */
  names?: VerifiedNames
}

type Profile = {did: string; handle: string; displayName?: string}
type Verifiers = Partial<Record<string, VerifierRights>>

/** Everything an account has verified, with what it stated by its rights. */
export async function fetchIssuedVerifications(
  issuer: string,
  rights: VerifierRights,
  now: Date,
): Promise<IssuedVerification[]> {
  const [verifications, statements] = await listRepoRecords(issuer, [
    VERIFICATION_COLLECTION,
    STATEMENT_COLLECTION,
  ])
  const byKey = new Map(statements.map(s => [s.rkey, s.value]))
  const out: IssuedVerification[] = []
  for (const {uri, rkey, value} of verifications) {
    const record = value as Record<string, unknown> | null
    if (
      typeof record?.subject !== 'string' ||
      typeof record.handle !== 'string' ||
      typeof record.createdAt !== 'string' ||
      record.subject === issuer
    ) {
      continue
    }
    const {subject, handle, createdAt} = record as Record<string, string>
    const statement = parseStatement(byKey.get(rkey), {subject, rights, now})
    out.push({
      issuer,
      uri,
      subject,
      createdAt,
      names: {
        handle,
        displayName:
          typeof record.displayName === 'string' ? record.displayName : '',
      },
      ...(statement && {
        statement: {...statement, issuer, byOwner: rights.isOwner},
      }),
    })
  }
  return out
}

function groupBySubject(verifications: IssuedVerification[]) {
  const groups = new Map<string, IssuedVerification[]>()
  for (const v of verifications) {
    const group = groups.get(v.subject)
    if (group) group.push(v)
    else groups.set(v.subject, [v])
  }
  return groups
}

function resolve(verifications: IssuedVerification[]): ResolvedStatement {
  return resolveStatements(verifications.flatMap(v => v.statement ?? []))
}

function latest<T extends {createdAt: string}>(items: T[]): T | undefined {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

function getOpinions(verifications: IssuedVerification[]): Opinion[] {
  const opinions = new Map<string, Opinion>()
  for (const {statement} of verifications) {
    if (!statement) continue
    const {kind, title} = statement
    opinions.set(`${kind} ${title ?? ''}`, {kind, ...(title && {title})})
  }
  return [...opinions.values()]
}

/** Whether what was last stated about an account is due for another look. */
function isDue(verifications: IssuedVerification[], now: Date): boolean {
  const {reviewOn} = latest(verifications.flatMap(v => v.statement ?? [])) ?? {}
  return !!reviewOn && new Date(reviewOn).getTime() <= now.getTime()
}

/**
 * What our verifiers need to look at, limited to what the viewer may settle.
 *
 * Accounts on our own lists keep their mark under any name, so they are never
 * `renamed`. Accounts without a profile (deleted or suspended) are left out.
 */
export function buildQueue({
  verifications,
  profiles,
  verifiers,
  revoked,
  viewer,
  viewerRights,
  now,
}: {
  verifications: IssuedVerification[]
  profiles: Map<string, Profile>
  verifiers: Verifiers
  revoked: Set<string>
  /** DID of the verifier who looks at it. */
  viewer: string
  viewerRights: VerifierRights
  now: Date
}): QueueItem[] {
  const items: QueueItem[] = []
  for (const [subject, group] of groupBySubject(verifications)) {
    const profile = profiles.get(subject)
    if (!profile || revoked.has(subject)) continue
    const mine = group.filter(v => v.issuer === viewer).map(v => v.uri)
    const isExempt = verifiers[subject]?.source === 'own'
    const valid = isExempt
      ? group
      : group.filter(v => matchesVerifiedNames(v.names, profile))

    if (valid.length === 0) {
      const statement = resolve(group)
      if (!mayState(viewerRights, statement)) continue
      items.push({
        subject,
        mine,
        reason: 'renamed',
        statement,
        names: latest(group)?.names,
      })
      continue
    }
    const statement = resolve(valid)
    if (statement.isDisputed) {
      if (valid.some(v => v.statement && mayState(viewerRights, v.statement))) {
        items.push({
          subject,
          mine,
          reason: 'disputed',
          statement,
          opinions: getOpinions(valid),
        })
      }
    } else if (isDue(valid, now) && mayState(viewerRights, statement)) {
      items.push({subject, mine, reason: 'due', statement})
    }
  }
  return items
}

export type TakeoverItem = {
  subject: string
  /** URIs of the viewer's own verifications of the account. */
  mine: string[]
  /** The names it was verified under last. */
  names?: VerifiedNames
  statement: ResolvedStatement
  /** Still named as verified, so it can be taken over without another look. */
  isUnchanged: boolean
}

/**
 * What would be lost without one verifier's word: the accounts nobody else
 * among our verifiers vouches for in the same way. Limited to what the viewer
 * may state.
 */
export function buildTakeover({
  verifications,
  others,
  profiles,
  revoked,
  viewer,
  viewerRights,
}: {
  verifications: IssuedVerification[]
  /** By all our verifiers but the one leaving. */
  others: IssuedVerification[]
  profiles: Map<string, Profile>
  revoked: Set<string>
  /** DID of the verifier who looks at it. */
  viewer: string
  viewerRights: VerifierRights
}): TakeoverItem[] {
  const othersBySubject = groupBySubject(others)
  const items: TakeoverItem[] = []
  for (const [subject, group] of groupBySubject(verifications)) {
    const profile = profiles.get(subject)
    if (!profile || revoked.has(subject)) continue
    const statement = resolve(group)
    if (!mayState(viewerRights, statement)) continue
    const byOthers = othersBySubject.get(subject) ?? []
    const remaining = byOthers.filter(v =>
      matchesVerifiedNames(v.names, profile),
    )
    if (remaining.length > 0) {
      const rest = resolve(remaining)
      // Others have settled it, or say the same
      if (
        remaining.some(v => v.statement?.byOwner) ||
        (rest.kind === statement.kind && rest.title === statement.title)
      ) {
        continue
      }
    }
    items.push({
      subject,
      mine: byOthers.filter(v => v.issuer === viewer).map(v => v.uri),
      names: latest(group)?.names,
      statement,
      isUnchanged: group.some(v => matchesVerifiedNames(v.names, profile)),
    })
  }
  return items
}
