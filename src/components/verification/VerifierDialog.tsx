import {View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'

import {getUserDisplayName} from '#/lib/getUserDisplayName'
import {useVerifierRights} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {useSession} from '#/state/session'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Text} from '#/components/Typography'
import {type FullVerificationState} from '#/components/verification'
import {useVerificationKindStrings} from '#/components/verification/kinds'
import {StatementDetails} from '#/components/verification/StatementDetails'
import {VerificationAnnouncementIllustration} from '#/components/verification/VerificationAnnouncementIllustration'
import {VerificationSources} from '#/components/verification/VerificationSources'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'

export {useDialogControl} from '#/components/Dialog'

const brandName = BRAND.name

export function VerifierDialog({
  control,
  profile,
  verificationState,
}: {
  control: Dialog.DialogControlProps
  profile: bsky.profile.AnyProfileView
  verificationState: FullVerificationState
}) {
  return (
    <Dialog.Outer control={control} nativeOptions={{preventExpansion: true}}>
      <Dialog.Handle />
      <Inner
        control={control}
        profile={profile}
        verificationState={verificationState}
      />
      <Dialog.Close />
    </Dialog.Outer>
  )
}

function Inner({
  profile,
  control,
  verificationState: state,
}: {
  control: Dialog.DialogControlProps
  profile: bsky.profile.AnyProfileView
  verificationState: FullVerificationState
}) {
  const t = useTheme()
  const {_} = useLingui()
  const {gtMobile} = useBreakpoints()
  const {currentAccount} = useSession()

  const isSelf = profile.did === currentAccount?.did
  const userName = getUserDisplayName(profile)
  const rights = useVerifierRights(profile.did)
  const {listRights} = useVerificationKindStrings()
  const rightsList = rights ? listRights(rights).join(', ') : ''
  const isOwn = state.profile.badge?.source !== 'external'
  const label = state.isOfficial
    ? _(msg`Official account of ${brandName}`)
    : isOwn
      ? isSelf
        ? _(msg`You are a trusted verifier`)
        : _(msg`${userName} is a trusted verifier`)
      : isSelf
        ? _(msg`You are a verifier elsewhere`)
        : _(msg`${userName} is a verifier elsewhere`)

  return (
    <Dialog.ScrollableInner
      label={label}
      style={[
        a.w_full,
        gtMobile && web({width: 'auto', maxWidth: 400, minWidth: 200}),
      ]}>
      <View style={[a.gap_lg]}>
        {isOwn && (
          <View
            style={[
              a.w_full,
              a.rounded_md,
              a.overflow_hidden,
              t.atoms.bg_contrast_25,
              {minHeight: 100},
            ]}>
            <VerificationAnnouncementIllustration />
          </View>
        )}

        <View style={[a.gap_sm]}>
          <Text
            style={[a.text_2xl, a.font_semi_bold, a.pr_4xl, a.leading_tight]}>
            {label}
          </Text>
          <Text style={[a.text_md, a.leading_snug]}>
            {state.isOfficial ? (
              <Trans>
                {brandName} itself runs this account and chooses who verifies
                others here. Only this account has a green check mark, and
                nobody else can verify it.
              </Trans>
            ) : isOwn ? (
              <Trans>
                {brandName} has chosen this account to verify others. Its check
                mark has a scalloped edge.
              </Trans>
            ) : (
              <Trans>
                This account verifies others, for example on Bluesky.{' '}
                {brandName} has not chosen it as a verifier, so its check mark
                is only an outline.
              </Trans>
            )}
          </Text>
        </View>

        {isOwn && rights && !state.isOfficial && (
          <Text style={[a.text_md, a.leading_snug]}>
            <Trans>May verify: {rightsList}</Trans>
          </Text>
        )}

        <StatementDetails statement={state.statement} />

        <VerificationSources
          verifications={state.verifications}
          subject={profile}
          isViewer={isSelf}
          outerDialogControl={control}
        />

        <View
          style={[
            a.w_full,
            a.gap_sm,
            a.justify_end,
            gtMobile ? [a.flex_row, a.justify_end] : [a.flex_col],
          ]}>
          <Button
            label={_(msg`Close dialog`)}
            size="small"
            color="secondary"
            onPress={() => {
              control.close()
            }}>
            <ButtonText>
              <Trans>Close</Trans>
            </ButtonText>
          </Button>
        </View>
      </View>
    </Dialog.ScrollableInner>
  )
}
