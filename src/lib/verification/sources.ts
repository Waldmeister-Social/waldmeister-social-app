import {
  matchesVerifiedNames,
  type VerifiedNames,
} from '#/lib/verification/names'
import {
  type IssuedStatement,
  type ResolvedStatement,
  resolveStatements,
  type VerificationKind,
  type VerifierRights,
} from '#/lib/verification/statement'
import {type app} from '#/lexicons'

/**
 * Who stands behind a verification: `own` for verifiers on Waldmeister's lists,
 * `external` for everyone else we honor (Mu's lists and Bluesky).
 */
export type VerificationSource = 'own' | 'external'

/**
 * What a verified account is. `public` stands for public bodies and people in
 * public office, `official` for our own account and no other. External
 * verifications only ever say `person`.
 */
export type VerificationCategory =
  'person' | 'organization' | 'public' | 'official'

/** What the mark beside a name says. */
export type VerificationBadge = {
  /** Color, and shape unless the account is a verifier. */
  category: VerificationCategory
  /** Filled for our own, an outline for external ones. */
  source: VerificationSource
  /** Scalloped edge: the account may verify others. */
  verifier: boolean
}

export type SourcedVerification = app.bsky.actor.defs.VerificationView & {
  source: VerificationSource
  /** What the issuer states the account is, if they do and may. */
  statement?: IssuedStatement
  /** No longer valid because the account is named differently now. */
  isRenamed?: boolean
}

/** Verification of an account by the verifiers on the lists we trust. */
export type ListVerification = {
  /**
   * Verifications of this subject issued by one of our trusted verifiers.
   * Without the name check (`CHECK_VERIFIED_NAMES`) they carry `isValid: true`
   * and an empty `createdAt`: the backlink index gives us the record's identity
   * but not its body, so the dialog resolves both where it fetches the record.
   */
  verifications: (SourcedVerification & {
    /** The names vouched for, where the record was read. */
    names?: VerifiedNames
  })[]
  /** Whether this subject is itself a trusted verifier. */
  isVerifier: boolean
  /** Our own account withdrew what our verifiers gave the subject. */
  isRevoked?: boolean
  /** What the subject may do as a verifier. */
  rights?: VerifierRights
  /**
   * The same by Bluesky's verifiers. Kept apart, because trusting our lists
   * means more than a mark: it also decides whose tiles run.
   */
  bluesky?: BlueskyVerification
}

export type BlueskyVerification = {
  verifications: {
    issuer: string
    uri: string
    createdAt: string
    names: VerifiedNames
  }[]
  isVerifier: boolean
}

/** Works out what Bluesky's AppView would say, from the records themselves. */
export function toBlueskyState(
  {verifications, isVerifier}: BlueskyVerification,
  names: {handle: string; displayName?: string},
): app.bsky.actor.defs.VerificationState | undefined {
  if (verifications.length === 0 && !isVerifier) return undefined
  const checked = verifications.map(({names: verified, ...v}) => ({
    ...v,
    isValid: matchesVerifiedNames(verified, names),
  })) as app.bsky.actor.defs.VerificationView[]
  return {
    verifications: checked,
    verifiedStatus: checked.some(v => v.isValid)
      ? 'valid'
      : checked.length > 0
        ? 'invalid'
        : 'none',
    trustedVerifierStatus: isVerifier ? 'valid' : 'none',
  }
}

export type MergedVerificationState = Omit<
  app.bsky.actor.defs.VerificationState,
  'verifications'
> & {
  verifications: SourcedVerification[]
  /** The best source of a valid verification, `own` before `external`. */
  verifiedSource?: VerificationSource
  /** Whose verifier the account is. */
  verifierSource?: VerificationSource
  /** What our verifiers state the account is, if they verified it. */
  statement?: ResolvedStatement
  /** Our own account withdrew what our verifiers gave the account. */
  isRevoked?: boolean
  /** The account is our own, `OFFICIAL_ACCOUNT_DID`. */
  isOfficial?: boolean
}

/** Our own account, whatever anyone says about it. */
export const OFFICIAL_STATE: MergedVerificationState = {
  verifications: [],
  verifiedStatus: 'valid',
  trustedVerifierStatus: 'valid',
  verifiedSource: 'own',
  verifierSource: 'own',
  isOfficial: true,
}

/**
 * Combines the verifications by our trusted verifiers with Bluesky's own
 * server-computed state. Ours head the list, and one valid verification from
 * either is enough. Returns undefined when neither source has anything.
 */
export function mergeVerifications({
  names,
  lists,
  bluesky,
}: {
  /** The account's current names. */
  names: {handle: string; displayName?: string}
  lists?: ListVerification
  bluesky?: app.bsky.actor.defs.VerificationState
}): MergedVerificationState | undefined {
  const isVerifier = lists?.isVerifier ?? false
  const ours: SourcedVerification[] = (lists?.verifications ?? []).map(
    ({names: verified, ...v}) => {
      const isRenamed = !!verified && !matchesVerifiedNames(verified, names)
      return {
        ...v,
        isValid: v.isValid && !isRenamed,
        ...(isRenamed && {isRenamed}),
      }
    },
  )

  if (!bluesky && ours.length === 0 && !isVerifier && !lists?.isRevoked) {
    return undefined
  }

  // Dedupe by record URI in case one of our verifiers is also honored by
  // Bluesky and the same record shows up in both sources.
  const seen = new Set(ours.map(v => v.uri))
  const verifications = [
    ...ours,
    ...(bluesky?.verifications ?? [])
      .filter(v => !seen.has(v.uri))
      .map(v => ({...v, source: 'external' as const})),
  ]

  const valid = ours.filter(v => v.isValid)
  const own = valid.filter(v => v.source === 'own')
  const verifiedStatus =
    valid.length > 0
      ? 'valid'
      : bluesky && bluesky.verifiedStatus !== 'none'
        ? bluesky.verifiedStatus
        : ours.length > 0
          ? 'invalid'
          : 'none'
  const trustedVerifierStatus = isVerifier
    ? 'valid'
    : (bluesky?.trustedVerifierStatus ?? 'none')

  return {
    verifications,
    ...(lists?.isRevoked && {isRevoked: true}),
    verifiedStatus,
    trustedVerifierStatus,
    statement:
      own.length > 0
        ? resolveStatements(own.flatMap(v => v.statement ?? []))
        : undefined,
    verifiedSource:
      own.length > 0
        ? 'own'
        : verifiedStatus === 'valid'
          ? 'external'
          : undefined,
    verifierSource: isVerifier
      ? (lists?.rights?.source ?? 'external')
      : trustedVerifierStatus === 'valid'
        ? 'external'
        : undefined,
  }
}

const CATEGORIES: Record<VerificationKind, VerificationCategory> = {
  person: 'person',
  organization: 'organization',
  publicBody: 'public',
  officeHolder: 'public',
}

/**
 * The mark for an account, or undefined for none. What we vouch for goes first:
 * an account we verified is marked as such even if it is a verifier elsewhere.
 */
export function getVerificationBadge({
  verifiedSource,
  verifierSource,
  statement,
  isOfficial,
}: Pick<
  MergedVerificationState,
  'verifiedSource' | 'verifierSource' | 'statement' | 'isOfficial'
>): VerificationBadge | undefined {
  if (isOfficial) return {category: 'official', source: 'own', verifier: true}
  const category = CATEGORIES[statement?.kind ?? 'person']
  if (verifierSource === 'own') return {category, source: 'own', verifier: true}
  if (verifiedSource === 'own') {
    return {category, source: 'own', verifier: false}
  }
  // Others do not tell us a category
  const external = {category: 'person', source: 'external'} as const
  if (verifierSource) return {...external, verifier: true}
  if (verifiedSource) return {...external, verifier: false}
  return undefined
}
