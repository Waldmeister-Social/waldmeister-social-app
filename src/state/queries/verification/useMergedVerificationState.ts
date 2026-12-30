import {
  INCLUDE_BLUESKY_VERIFICATIONS,
  VERIFICATION_DENYLIST_DIDS,
} from '#/lib/constants'
import {
  type MergedVerificationState,
  mergeVerifications,
} from '#/lib/verification/sources'
import {useMuVerificationQuery} from '#/state/queries/verification/useMuVerificationQuery'
import type * as bsky from '#/types/bsky'

/**
 * Combines our on-protocol verification (issued by our trusted verifiers,
 * resolved via Constellation) with Bluesky's own server-computed verification.
 *
 * Bluesky's verifications are shown additively, unless disabled via
 * `INCLUDE_BLUESKY_VERIFICATIONS`, in which case only ours count.
 *
 * Returns a superset of the `VerificationState` shape the rest of the app
 * consumes. Returns undefined when neither source has anything, matching the
 * "no verification" path. While our query is loading we fall back to
 * Bluesky-only and upgrade once it resolves.
 */
export function useMergedVerificationState({
  profile,
}: {
  profile?: bsky.profile.AnyProfileView
}): MergedVerificationState | undefined {
  const {data: lists} = useMuVerificationQuery({did: profile?.did})

  if (!profile) return undefined

  // Never surface verification for denylisted accounts, regardless of what
  // Bluesky or our trusted verifiers say. Returning undefined matches the
  // "no verification" path, so every badge/dialog treats them as unverified.
  if (VERIFICATION_DENYLIST_DIDS.has(profile.did)) return undefined

  return mergeVerifications({
    names: profile,
    lists,
    bluesky: INCLUDE_BLUESKY_VERIFICATIONS ? profile.verification : undefined,
  })
}
