import {
  matchesVerifiedNames,
  type VerifiedNames,
} from '#/lib/verification/names'
import {type app} from '#/lexicons'

/**
 * Who stands behind a verification: `own` for verifiers on Waldmeister's lists,
 * `external` for everyone else we honor (Mu's lists and Bluesky).
 */
export type VerificationSource = 'own' | 'external'

/**
 * What a verified account is. `public` stands for public bodies and people in
 * public office. External verifications only ever say `person`.
 */
export type VerificationCategory = 'person' | 'organization' | 'public'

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
  /** Whose list makes the subject a verifier. */
  verifierSource?: VerificationSource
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
    ({names: verified, ...v}) => ({
      ...v,
      isValid:
        v.isValid && (!verified || matchesVerifiedNames(verified, names)),
    }),
  )

  if (!bluesky && ours.length === 0 && !isVerifier) return undefined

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
    verifiedStatus,
    trustedVerifierStatus,
    verifiedSource: valid.some(v => v.source === 'own')
      ? 'own'
      : verifiedStatus === 'valid'
        ? 'external'
        : undefined,
    verifierSource: isVerifier
      ? (lists?.verifierSource ?? 'external')
      : trustedVerifierStatus === 'valid'
        ? 'external'
        : undefined,
  }
}

/**
 * The mark for an account, or undefined for none. What we vouch for goes first:
 * an account we verified is marked as such even if it is a verifier elsewhere.
 */
export function getVerificationBadge({
  verifiedSource,
  verifierSource,
}: Pick<MergedVerificationState, 'verifiedSource' | 'verifierSource'>):
  VerificationBadge | undefined {
  // Records do not carry a category yet
  const category = 'person'
  if (verifierSource === 'own') return {category, source: 'own', verifier: true}
  if (verifiedSource === 'own') {
    return {category, source: 'own', verifier: false}
  }
  if (verifierSource) return {category, source: verifierSource, verifier: true}
  if (verifiedSource) return {category, source: verifiedSource, verifier: false}
  return undefined
}
