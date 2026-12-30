import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {type VerifiedNames} from '#/lib/verification/names'
import {type Opinion} from '#/lib/verification/queue'
import {type ResolvedStatement} from '#/lib/verification/statement'
import {logger} from '#/logger'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useVerificationCreateMutation} from '#/state/queries/verification/useVerificationCreateMutation'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import * as ProfileCard from '#/components/ProfileCard'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {useVerificationKindStrings} from '#/components/verification/kinds'
import type * as bsky from '#/types/bsky'
import {toStatementInput} from './toStatementInput'

/** An account to look at, what it was verified as, and what to do about it. */
export function QueueCard({
  item,
  previousNames,
  opinions = [],
  canConfirm,
  isDisabled = false,
  onEdit,
}: {
  item: {
    profile: bsky.profile.AnyProfileView
    statement: ResolvedStatement
    /** URIs of the user's own verifications of the account. */
    mine: string[]
  }
  /** What it was called when verified. For verifiers' eyes only. */
  previousNames?: VerifiedNames
  /** What verifiers say, if they disagree. */
  opinions?: Opinion[]
  /** Whether it is clear what there is to confirm. */
  canConfirm: boolean
  isDisabled?: boolean
  onEdit: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {names: kindNames} = useVerificationKindStrings()
  const moderationOpts = useModerationOpts()
  const {mutateAsync: create, isPending} = useVerificationCreateMutation()
  const {profile, statement, mine} = item
  if (!moderationOpts) return null

  const previously =
    previousNames &&
    (previousNames.displayName
      ? `${previousNames.displayName} (@${previousNames.handle})`
      : `@${previousNames.handle}`)
  const describe = ({kind, title}: Opinion) =>
    title ? `${kindNames[kind]}: ${title}` : kindNames[kind]
  const verifiedAs = describe(statement)
  const contradictions = opinions
    .map(opinion => l`“${describe(opinion)}”`)
    .join(' / ')

  const onConfirm = async () => {
    try {
      await create({
        profile,
        statement: toStatementInput(statement),
        replaces: mine,
      })
      Toast.show(l`Account confirmed`)
    } catch (e) {
      Toast.show(l`Verification failed, please try again.`, {type: 'error'})
      logger.error('Failed to confirm a verification', {safeMessage: e})
    }
  }

  return (
    <View
      testID={`queueCard-${profile.handle}`}
      style={[
        a.gap_md,
        a.p_lg,
        a.border,
        a.rounded_md,
        t.atoms.border_contrast_low,
      ]}>
      <ProfileCard.Link profile={profile}>
        <ProfileCard.Outer>
          <ProfileCard.Header>
            <ProfileCard.Avatar
              profile={profile}
              moderationOpts={moderationOpts}
            />
            <ProfileCard.NameAndHandle
              profile={profile}
              moderationOpts={moderationOpts}
            />
          </ProfileCard.Header>
        </ProfileCard.Outer>
      </ProfileCard.Link>
      <View style={[a.gap_xs]}>
        {previously ? (
          <Text emoji style={[a.leading_snug]}>
            <Trans>Verified under the name {previously}</Trans>
          </Text>
        ) : null}
        <Text emoji style={[a.leading_snug, t.atoms.text_contrast_medium]}>
          {statement.isDisputed ? (
            contradictions ? (
              <Trans>Verifiers say: {contradictions}</Trans>
            ) : (
              <Trans>Verifiers say different things about this account.</Trans>
            )
          ) : (
            <Trans>Verified as {verifiedAs}</Trans>
          )}
        </Text>
      </View>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        {canConfirm && (
          <Button
            testID={`queueConfirm-${profile.handle}`}
            label={l`Confirm ${profile.handle}`}
            size="small"
            color="primary"
            disabled={isPending || isDisabled}
            onPress={() => void onConfirm()}>
            <ButtonText>
              <Trans>Confirm again</Trans>
            </ButtonText>
            {isPending && <ButtonIcon icon={Loader} />}
          </Button>
        )}
        <Button
          testID={`queueEdit-${profile.handle}`}
          label={l`Change verification of ${profile.handle}`}
          size="small"
          color="secondary"
          disabled={isPending || isDisabled}
          onPress={onEdit}>
          <ButtonText>
            {canConfirm ? <Trans>Change</Trans> : <Trans>Decide</Trans>}
          </ButtonText>
        </Button>
      </View>
    </View>
  )
}
