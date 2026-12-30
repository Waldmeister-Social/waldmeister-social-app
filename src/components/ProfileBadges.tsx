import {View} from 'react-native'

import {isCakeDay} from '#/lib/cake-day'
import {HITSLOP_20} from '#/lib/constants'
import {useProfileShadow} from '#/state/cache/profile-shadow'
import {useTickEveryMinute} from '#/state/shell/tick-every-minute'
import {atoms as a, useAlf, type ViewStyleProp} from '#/alf'
import {useNativeFontScale} from '#/alf/util/dimensions'
import {BotBadge, BotBadgeButton, isBotAccount} from '#/components/BotBadge'
import {CakeDayBadge} from '#/components/CakeDayBadge'
import {SupporterBadge} from '#/components/SupporterBadge'
import {useSimpleVerificationState} from '#/components/verification'
import {VerificationCheck} from '#/components/verification/VerificationCheck'
import {VerificationCheckButton} from '#/components/verification/VerificationCheckButton'
import {useIsSupporter} from '#/features/supporter'
import type * as bsky from '#/types/bsky'

export type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const verificationIconSizes: Record<Size, number> = {
  xs: 12,
  sm: 15,
  md: 17,
  lg: 21,
  xl: 25,
} as const

const botIconSizes: Record<Size, number> = {
  xs: 13,
  sm: 16,
  md: 18,
  lg: 22,
  xl: 26,
} as const

/*
 * Inside a Text, the badges sit with their bottom on the baseline on every
 * platform (iOS needs patches/react-native/inline-view-baseline.patch). They
 * are taller than the cap height of the names they follow, which leaves them
 * above its centre, so nudge them down by that. Upstream measured 0.75pt for its
 * badges (in the Storybook "Profile badges" section); ours are 3pt larger (xs
 * 2pt), and half of that adds to it.
 */
const inlineOffsets: Record<Size, number> = {
  xs: 1.75,
  sm: 2.25,
  md: 2.25,
  lg: 2.25,
  xl: 2.25,
} as const

export function ProfileBadges({
  profile,
  interactive = false,
  inline = false,
  size,
  style,
  allowFontScaling = true,
}: ViewStyleProp & {
  profile: bsky.profile.AnyProfileView
  interactive?: boolean
  /**
   * Set when the badges are rendered inside a `Text`, after a name, so that
   * they're centred on the name's cap height.
   */
  inline?: boolean
  size: Size
  allowFontScaling?: boolean
}) {
  const shadowed = useProfileShadow(profile)
  const verification = useSimpleVerificationState({profile})
  const tick = useTickEveryMinute(Boolean(shadowed.createdAt))
  const showCake = isCakeDay(shadowed.createdAt, tick || Date.now())
  const isSupporter = useIsSupporter(profile.did)
  // In render order: the supporter mark sits right after the check.
  const badgeVisibility = [
    verification.showBadge,
    isSupporter,
    isBotAccount(shadowed),
    showCake,
  ]
  const badgeCount = badgeVisibility.filter(Boolean).length
  const nativeScaleMultiplier = useNativeFontScale()
  const {
    fonts: {scaleMultiplier: alfScaleMultiplier},
  } = useAlf()

  // if nothing to show, don't render the container at all
  if (badgeCount < 1) return null

  const isOnTheSmallSide = size === 'xs' || size === 'sm'

  const scaleMultiplier = allowFontScaling
    ? nativeScaleMultiplier * alfScaleMultiplier
    : 1

  const verificationIconWidth = verificationIconSizes[size] * scaleMultiplier
  const botIconWidth = botIconSizes[size] * scaleMultiplier

  const gap = isOnTheSmallSide ? a.gap_2xs : a.gap_xs
  const padding = gap.gap / 2
  const hitSlops = []
  let visibleBadgeIndex = 0
  for (const isVisible of badgeVisibility) {
    if (!isVisible) {
      hitSlops.push(HITSLOP_20)
      continue
    }
    const index = visibleBadgeIndex++
    hitSlops.push({
      ...HITSLOP_20,
      left: index === 0 ? HITSLOP_20.left : padding,
      right: index === badgeCount - 1 ? HITSLOP_20.right : padding,
    })
  }

  return (
    <View
      style={[
        a.flex_row,
        a.align_center,
        gap,
        inline && [
          a.px_2xs,
          {transform: [{translateY: inlineOffsets[size] * scaleMultiplier}]},
        ],
        style,
      ]}>
      {interactive ? (
        <VerificationCheckButton
          profile={shadowed}
          width={verificationIconWidth}
          hitSlop={hitSlops[0]}
        />
      ) : verification.showBadge ? (
        <VerificationCheck
          badge={verification.badge}
          width={verificationIconWidth}
        />
      ) : null}
      {isSupporter && (
        <SupporterBadge
          width={verificationIconWidth}
          interactive={interactive}
          hitSlop={hitSlops[1]}
        />
      )}
      {interactive ? (
        <BotBadgeButton
          profile={shadowed}
          width={botIconWidth}
          hitSlop={hitSlops[2]}
        />
      ) : (
        <BotBadge profile={shadowed} width={botIconWidth} />
      )}
      {showCake && (
        <CakeDayBadge
          width={botIconWidth}
          interactive={interactive}
          hitSlop={hitSlops[3]}
        />
      )}
    </View>
  )
}
