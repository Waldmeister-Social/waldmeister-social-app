import {Trans} from '@lingui/react/macro'

import {CHECK_VERIFIED_NAMES} from '#/lib/constants'
import {isSameDisplayName} from '#/lib/verification/names'
import {Admonition} from '#/components/Admonition'
import {useFullVerificationState} from '#/components/verification'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'

const brandName = BRAND.name

/**
 * Tells verified users what changing their name does to their check mark,
 * before they do it. Renders nothing for those who keep it.
 */
export function RenameWarning({
  profile,
  displayName,
  children = null,
}: {
  profile: bsky.profile.AnyProfileView
  /** The new display name. Leave out if the handle changes. */
  displayName?: string
  /** What to show those verified elsewhere only, by the rules there. */
  children?: React.ReactNode
}) {
  const {profile: state, verifications} = useFullVerificationState({profile})
  if (!state.isVerified || state.role !== 'default') return null
  if (state.badge?.source !== 'own' || !CHECK_VERIFIED_NAMES) return children

  const keepsMark =
    displayName !== undefined &&
    isSameDisplayName(displayName, profile.displayName ?? '')
  if (keepsMark && verifications.every(v => v.source === 'own')) return null
  if (keepsMark) return children
  return (
    <Admonition type="warning">
      <Trans>
        You are verified. If you change your name or handle, your check mark is
        paused until a verifier for {brandName} confirms your account again.
        Emoji, spaces and capitalization in your name do not matter.
      </Trans>
    </Admonition>
  )
}
