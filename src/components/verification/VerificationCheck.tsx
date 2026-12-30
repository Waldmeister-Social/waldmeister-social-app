import {type VerificationBadge} from '#/lib/verification/sources'
import {OrganizationCheck} from '#/components/icons/brands/OrganizationCheck'
import {PublicBodyCheck} from '#/components/icons/brands/PublicBodyCheck'
import {
  VerifiedCheck,
  VerifiedCheckOutline,
} from '#/components/icons/brands/VerifiedCheck'
import {
  VerifierCheck,
  VerifierCheckOutline,
} from '#/components/icons/brands/VerifierCheck'
import {type Props} from '#/components/icons/common'
import {VERIFICATION_COLORS} from '#/components/verification/colors'

const SHAPES = {
  person: VerifiedCheck,
  organization: OrganizationCheck,
  public: PublicBodyCheck,
  // Always a verifier, so this is never drawn
  official: VerifiedCheck,
}

function getIcon({category, source, verifier}: VerificationBadge) {
  // Others do not tell us a category, so their outlines need no more shapes
  if (source === 'external') {
    return verifier ? VerifierCheckOutline : VerifiedCheckOutline
  }
  return verifier ? VerifierCheck : SHAPES[category]
}

const DEFAULT_BADGE: VerificationBadge = {
  category: 'person',
  source: 'own',
  verifier: false,
}

/**
 * The mark for a verified account or a verifier: color and shape say what the
 * account is, a scalloped edge that it may verify others, and an outline that
 * others vouch for it, not we.
 */
export function VerificationCheck({
  badge = DEFAULT_BADGE,
  fill = VERIFICATION_COLORS[badge.category],
  ...rest
}: Props & {
  badge?: VerificationBadge
}) {
  const Icon = getIcon(badge)
  return <Icon fill={fill} {...rest} />
}
