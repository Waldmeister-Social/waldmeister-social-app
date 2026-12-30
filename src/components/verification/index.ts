import {useMemo} from 'react'

import {
  getVerificationBadge,
  type SourcedVerification,
  type VerificationBadge,
} from '#/lib/verification/sources'
import {type ResolvedStatement} from '#/lib/verification/statement'
import {usePreferencesQuery} from '#/state/queries/preferences'
import {useCurrentAccountProfile} from '#/state/queries/useCurrentAccountProfile'
import {useMergedVerificationState} from '#/state/queries/verification/useMergedVerificationState'
import {useSession} from '#/state/session'
import type * as bsky from '#/types/bsky'

export type FullVerificationState = {
  profile: {
    role: 'default' | 'verifier'
    isVerified: boolean
    wasVerified: boolean
    isViewer: boolean
    showBadge: boolean
    /** The mark the account has earned, whether or not it is shown. */
    badge?: VerificationBadge
  }
  viewer:
    | {
        role: 'default'
        isVerified: boolean
      }
    | {
        role: 'verifier'
        isVerified: boolean
        hasIssuedVerification: boolean
      }
  /**
   * The merged verification records (ours + Bluesky's), exposed so consumers
   * read these instead of reaching into `profile.verification` directly.
   */
  verifications: SourcedVerification[]
  /** What our verifiers state the account is, if they verified it. */
  statement?: ResolvedStatement
  /** Our own account withdrew what our verifiers gave the account. */
  isRevoked: boolean
  /** The account is our own, which nobody can verify. */
  isOfficial: boolean
}

export function useFullVerificationState({
  profile,
}: {
  profile: bsky.profile.AnyProfileView
}): FullVerificationState {
  const {currentAccount} = useSession()
  const currentAccountProfile = useCurrentAccountProfile()
  const profileState = useSimpleVerificationState({profile})
  const viewerState = useSimpleVerificationState({
    profile: currentAccountProfile,
  })
  const merged = useMergedVerificationState({profile})

  return useMemo(() => {
    const verifications = merged?.verifications || []
    const wasVerified =
      profileState.role === 'default' &&
      !profileState.isVerified &&
      verifications.length > 0
    const hasIssuedVerification = Boolean(
      viewerState &&
      viewerState.role === 'verifier' &&
      profileState.role === 'default' &&
      verifications.find(v => v.issuer === currentAccount?.did),
    )

    return {
      profile: {
        ...profileState,
        wasVerified,
        isViewer: profile.did === currentAccount?.did,
        showBadge: profileState.showBadge,
      },
      viewer:
        viewerState.role === 'verifier'
          ? {
              role: 'verifier',
              isVerified: viewerState.isVerified,
              hasIssuedVerification,
            }
          : {
              role: 'default',
              isVerified: viewerState.isVerified,
            },
      verifications,
      statement: merged?.statement,
      isRevoked: !!merged?.isRevoked,
      isOfficial: !!merged?.isOfficial,
    }
  }, [profile, currentAccount, profileState, viewerState, merged])
}

export type SimpleVerificationState = {
  role: 'default' | 'verifier'
  isVerified: boolean
  showBadge: boolean
  /** The mark the account has earned, whether or not it is shown. */
  badge?: VerificationBadge
  /** Lost the mark by changing its name, until a verifier confirms it again. */
  isPaused?: boolean
  /** The public office held or run for, if it is to be shown. */
  title?: string
}

export function useSimpleVerificationState({
  profile,
}: {
  profile?: bsky.profile.AnyProfileView
}): SimpleVerificationState {
  const preferences = usePreferencesQuery()
  const merged = useMergedVerificationState({profile})
  const prefs = useMemo(
    () => preferences.data?.verificationPrefs || {hideBadges: false},
    [preferences.data?.verificationPrefs],
  )
  return useMemo(() => {
    if (!profile || !merged) {
      return {
        role: 'default',
        isVerified: false,
        showBadge: false,
      }
    }

    const {verifiedStatus, trustedVerifierStatus} = merged
    const isVerifiedUser = ['valid', 'invalid'].includes(verifiedStatus)
    const isVerifierUser = ['valid', 'invalid'].includes(trustedVerifierStatus)
    const isVerified =
      (isVerifiedUser && verifiedStatus === 'valid') ||
      (isVerifierUser && trustedVerifierStatus === 'valid')

    return {
      role: isVerifierUser ? 'verifier' : 'default',
      isVerified,
      showBadge: prefs.hideBadges ? false : isVerified,
      badge: getVerificationBadge(merged),
      isPaused: !isVerified && merged.verifications.some(v => v.isRenamed),
      title: prefs.hideBadges ? undefined : merged.statement?.title,
    }
  }, [profile, merged, prefs])
}

/**
 * Our own avatar and those of organizations and public bodies we verified are
 * square, those of people round. Returns undefined to leave the shape as it is otherwise.
 *
 * Pass no profile where the shape would not tell, such as in small avatars, to
 * save looking up the verification.
 */
export function useVerifiedAvatarShape(
  profile: bsky.profile.AnyProfileView | undefined,
): 'square' | undefined {
  const {badge, showBadge} = useSimpleVerificationState({profile})
  const merged = useMergedVerificationState({profile})
  const kind = merged?.statement?.kind
  return showBadge &&
    badge?.source === 'own' &&
    (merged?.isOfficial || kind === 'organization' || kind === 'publicBody')
    ? 'square'
    : undefined
}
