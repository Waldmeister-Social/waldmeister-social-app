import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {OFFICIAL_ACCOUNT_DID} from '#/lib/constants'
import {STATEMENT_TITLE_LENGTH} from '#/lib/verification/const'
import {type VerificationBadge} from '#/lib/verification/sources'
import {
  cleanTitle,
  isReservedTitle,
  type VerificationKind,
  type VerifierRights,
} from '#/lib/verification/statement'
import {logger} from '#/logger'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useVerifierRights} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {useVerificationCreateMutation} from '#/state/queries/verification/useVerificationCreateMutation'
import {type StatementInput} from '#/state/queries/verification/writes'
import {useSession} from '#/state/session'
import {atoms as a, useBreakpoints} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {type DialogControlProps} from '#/components/Dialog'
import * as DateField from '#/components/forms/DateField'
import * as TextField from '#/components/forms/TextField'
import * as Toggle from '#/components/forms/Toggle'
import {Loader} from '#/components/Loader'
import * as ProfileCard from '#/components/ProfileCard'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {useFullVerificationState} from '#/components/verification'
import {useVerificationKindStrings} from '#/components/verification/kinds'
import {VerificationCheck} from '#/components/verification/VerificationCheck'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'

const brandName = BRAND.name

/**
 * Verifies an account, or changes the user's verification of it. What there is
 * to choose from depends on what the user may verify.
 */
export function VerificationCreatePrompt({
  control,
  profile,
  initial,
  onClose,
}: {
  control: DialogControlProps
  profile: bsky.profile.AnyProfileView
  /** What to start from, if the user has not verified the account. */
  initial?: StatementInput
  onClose?: () => void
}) {
  return (
    <Prompt.Outer control={control} onClose={onClose}>
      <Inner control={control} profile={profile} initial={initial} />
      <Dialog.Close />
    </Prompt.Outer>
  )
}

const BADGE_CATEGORIES = {
  person: 'person',
  organization: 'organization',
  publicBody: 'public',
  officeHolder: 'public',
} satisfies Record<VerificationKind, VerificationBadge['category']>

function getKinds(rights: VerifierRights | undefined): VerificationKind[] {
  return [
    'person',
    ...(rights?.organization ? (['organization'] as const) : []),
    ...(rights?.publicBody ? (['publicBody', 'officeHolder'] as const) : []),
  ]
}

/** `YYYY-MM-DD` of a date in the user's time zone. */
function toDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function Inner({
  control,
  profile,
  initial,
}: {
  control: DialogControlProps
  profile: bsky.profile.AnyProfileView
  /** What to start from, if the user has not verified the account. */
  initial?: StatementInput
}) {
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const {currentAccount} = useSession()
  const moderationOpts = useModerationOpts()
  const rights = useVerifierRights(currentAccount?.did)
  const {verifications, isRevoked} = useFullVerificationState({profile})
  const {names} = useVerificationKindStrings()
  const {mutateAsync: create, isPending} = useVerificationCreateMutation()

  const mine = verifications.filter(v => v.issuer === currentAccount?.did)
  const others = verifications.filter(
    v => v.issuer !== currentAccount?.did && v.statement,
  )
  const current = mine.find(v => v.statement)?.statement ?? initial
  const isBlocked = isRevoked && currentAccount?.did !== OFFICIAL_ACCOUNT_DID

  const [kind, setKind] = useState<VerificationKind>(current?.kind ?? 'person')
  const [title, setTitle] = useState(current?.title ?? '')
  const [hasEnd, setHasEnd] = useState(!!current?.validUntil)
  const [end, setEnd] = useState(
    current?.validUntil ? toDay(new Date(current.validUntil)) : '',
  )
  // A date that has come is done with once the verifier confirms
  const reviewOn = current?.reviewOn ? toDay(new Date(current.reviewOn)) : ''
  const isReviewAhead = reviewOn > toDay(new Date())
  const [hasReview, setHasReview] = useState(isReviewAhead)
  const [review, setReview] = useState(isReviewAhead ? reviewOn : '')
  const [error, setError] = useState('')

  const kinds = getKinds(rights)
  const canHaveTitle =
    !!rights?.publicBody && (kind === 'person' || kind === 'officeHolder')
  const cleanedTitle = canHaveTitle ? cleanTitle(title) : ''
  // Only what can lapse needs an end: a title, and with it the office
  const canHaveEnd = canHaveTitle && !!cleanedTitle
  const canHaveReview = rights?.source === 'own'
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)

  const onConfirm = async () => {
    setError('')
    if (kind === 'officeHolder' && !cleanedTitle) {
      setError(l`Enter which office the person holds.`)
      return
    }
    if (isReservedTitle(cleanedTitle)) {
      setError(
        l`Only the team list of ${brandName} says who is on the team. Enter the role alone.`,
      )
      return
    }
    if (canHaveEnd && hasEnd && !(end >= toDay(tomorrow))) {
      setError(l`Choose an end date in the future.`)
      return
    }
    if (canHaveReview && hasReview && !(review >= toDay(tomorrow))) {
      setError(l`Choose a day in the future to check this again.`)
      return
    }
    const statement: StatementInput = {
      kind,
      ...(cleanedTitle ? {title: cleanedTitle} : {}),
      ...(canHaveEnd && hasEnd
        ? {validUntil: new Date(`${end}T23:59:59`).toISOString()}
        : {}),
      ...(canHaveReview && hasReview
        ? {reviewOn: new Date(`${review}T00:00:00`).toISOString()}
        : {}),
    }
    // A plain verification says all there is to say about a person, unless
    // others say something else
    const isPlain =
      kind === 'person' &&
      !cleanedTitle &&
      !statement.reviewOn &&
      others.length === 0
    try {
      await create({
        profile,
        statement: isPlain ? undefined : statement,
        replaces: mine.map(v => v.uri),
      })
      Toast.show(
        mine.length > 0 ? l`Verification changed` : l`Successfully verified`,
      )
      control.close()
    } catch (e) {
      setError(l`Verification failed, please try again.`)
      logger.error('Failed to create a verification', {safeMessage: e})
    }
  }

  const confirmLabel =
    mine.length > 0 ? l`Change verification` : l`Verify account`

  return (
    <>
      <View style={[a.flex_row, a.align_center, a.gap_sm, a.pb_sm]}>
        <VerificationCheck
          width={20}
          badge={{
            category: BADGE_CATEGORIES[kind],
            source: 'own',
            verifier: false,
          }}
        />
        <Prompt.TitleText style={[a.pb_0]}>
          {mine.length > 0
            ? l`Change your verification?`
            : l`Verify this account?`}
        </Prompt.TitleText>
      </View>
      <Prompt.DescriptionText>
        {l`This action can be undone at any time.`}
      </Prompt.DescriptionText>

      {moderationOpts ? (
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
      ) : null}

      {profile.displayName ? (
        <View style={[a.pt_lg, a.gap_lg]}>
          {others.length > 0 && (
            <Admonition type="info">
              <Trans>
                Others have already said what this account is. If you disagree,
                it is shown as a person until that is settled, unless you manage
                the verifiers.
              </Trans>
            </Admonition>
          )}

          {kinds.length > 1 && (
            <Toggle.Group
              type="radio"
              label={l`What is this account?`}
              values={[kind]}
              onChange={values => {
                setKind(values[0] as VerificationKind)
                setError('')
              }}>
              <View style={[a.gap_sm]}>
                {kinds.map(option => (
                  <Toggle.Item
                    key={option}
                    name={option}
                    label={names[option]}
                    testID={`verificationKind-${option}`}>
                    <Toggle.Radio />
                    <Toggle.LabelText>{names[option]}</Toggle.LabelText>
                  </Toggle.Item>
                ))}
              </View>
            </Toggle.Group>
          )}

          {canHaveTitle && (
            <View>
              <TextField.LabelText>
                {kind === 'officeHolder' ? (
                  <Trans>Office</Trans>
                ) : (
                  <Trans>Role or candidacy (optional)</Trans>
                )}
              </TextField.LabelText>
              <TextField.Root>
                <TextField.Input
                  testID="verificationTitle"
                  label={
                    kind === 'officeHolder'
                      ? l`e.g. Member of the Bundestag`
                      : l`e.g. Candidate for the Bundestag`
                  }
                  value={title}
                  onChangeText={value => {
                    setTitle(value)
                    setError('')
                  }}
                  maxLength={STATEMENT_TITLE_LENGTH}
                />
              </TextField.Root>
            </View>
          )}

          {canHaveEnd && (
            <View style={[a.gap_sm]}>
              <Toggle.Item
                name="hasEnd"
                type="checkbox"
                label={l`Ends on a certain date`}
                value={hasEnd}
                onChange={setHasEnd}
                testID="verificationHasEnd">
                <Toggle.Checkbox />
                <Toggle.LabelText>
                  <Trans>Ends on a certain date</Trans>
                </Toggle.LabelText>
              </Toggle.Item>
              {hasEnd && (
                <DateField.DateField
                  testID="verificationEnd"
                  label={l`Last day`}
                  value={end}
                  minimumDate={toDay(tomorrow)}
                  onChangeDate={date => {
                    setEnd(date)
                    setError('')
                  }}
                />
              )}
            </View>
          )}

          {canHaveReview && (
            <View style={[a.gap_sm]}>
              <Toggle.Item
                name="hasReview"
                type="checkbox"
                label={l`Remind verifiers to check again`}
                value={hasReview}
                onChange={setHasReview}
                testID="verificationHasReview">
                <Toggle.Checkbox />
                <Toggle.LabelText>
                  <Trans>Remind verifiers to check again</Trans>
                </Toggle.LabelText>
              </Toggle.Item>
              {hasReview && (
                <DateField.DateField
                  testID="verificationReview"
                  label={l`Check again on`}
                  value={review}
                  minimumDate={toDay(tomorrow)}
                  onChangeDate={date => {
                    setReview(date)
                    setError('')
                  }}
                />
              )}
            </View>
          )}

          {isBlocked && (
            <Admonition type="warning">
              <Trans>
                {brandName} has withdrawn verification from this account. Only
                its official account can allow it again.
              </Trans>
            </Admonition>
          )}
        </View>
      ) : null}

      {error ? (
        <View style={[a.pt_lg]}>
          <Admonition type="error">{error}</Admonition>
        </View>
      ) : null}

      <View style={[a.pt_xl]}>
        {profile.displayName ? (
          <Prompt.Actions>
            <Button
              testID="verificationConfirm"
              color="primary"
              size={gtMobile ? 'small' : 'large'}
              label={confirmLabel}
              disabled={isPending || isBlocked}
              onPress={() => void onConfirm()}>
              <ButtonText>{confirmLabel}</ButtonText>
              {isPending && <ButtonIcon icon={Loader} />}
            </Button>
            <Prompt.Cancel />
          </Prompt.Actions>
        ) : (
          <Admonition type="warning">
            <Trans>
              This user does not have a display name, and therefore cannot be
              verified.
            </Trans>
          </Admonition>
        )}
      </View>
    </>
  )
}
