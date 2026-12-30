import {type StyleProp, View, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {VerifierCheckOutline} from '#/components/icons/brands/VerifierCheck'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {Flag_Stroke2_Corner0_Rounded as FlagIcon} from '#/components/icons/Flag'
import {Text} from '#/components/Typography'
import {useSimpleVerificationState} from '#/components/verification'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'

const brandName = BRAND.name

/**
 * A line under an account's name with something about the account that does not
 * come from the account itself, whatever the source.
 */
export function ProfileNote({
  icon: Icon,
  label,
  text,
  style,
}: {
  icon: React.ComponentType<SVGIconProps>
  /** Read out in place of the text, naming who says so. */
  label: string
  text: string
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  return (
    <View
      testID="profileNote"
      accessible
      accessibilityLabel={label}
      accessibilityHint=""
      style={[a.flex_row, a.align_center, a.gap_xs, a.max_w_full, style]}>
      <Icon width={13} fill={t.atoms.text_contrast_medium.color} />
      <Text
        numberOfLines={1}
        style={[
          a.flex_shrink,
          a.text_sm,
          a.leading_snug,
          t.atoms.text_contrast_medium,
        ]}>
        {text}
      </Text>
    </View>
  )
}

/**
 * The public office our verifiers confirmed that the account holds or runs for,
 * or that it is our own account.
 */
export function VerifiedTitle({
  profile,
  showSource = false,
  style,
}: {
  profile: bsky.profile.AnyProfileView
  /** Also say who confirmed it, to tell it from the account's own description. */
  showSource?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const {t: l} = useLingui()
  const {title, badge, showBadge} = useSimpleVerificationState({profile})
  if (showBadge && badge?.category === 'official') {
    const text = l`Official account of ${brandName}`
    return (
      <ProfileNote
        icon={VerifierCheckOutline}
        label={text}
        text={text}
        style={style}
      />
    )
  }
  if (!title) return null
  return (
    <ProfileNote
      icon={FlagIcon}
      label={l`${title}, confirmed by ${brandName}`}
      text={showSource ? l`${title} · confirmed by ${brandName}` : title}
      style={style}
    />
  )
}
