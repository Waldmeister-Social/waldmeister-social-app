import {View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'

import {CHECK_VERIFIED_NAMES} from '#/lib/constants'
import {matchesVerifiedNames} from '#/lib/verification/names'
import {type SourcedVerification} from '#/lib/verification/sources'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {useVerificationRecordQuery} from '#/state/queries/verification/useVerificationRecordQuery'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon} from '#/components/Button'
import type * as Dialog from '#/components/Dialog'
import {useDialogControl} from '#/components/Dialog'
import {Trash_Stroke2_Corner0_Rounded as TrashIcon} from '#/components/icons/Trash'
import * as ProfileCard from '#/components/ProfileCard'
import {Text} from '#/components/Typography'
import {VerificationRemovePrompt} from '#/components/verification/VerificationRemovePrompt'
import type * as bsky from '#/types/bsky'

/** Everyone who vouches for an account: our verifiers, then external ones. */
export function VerificationSources({
  verifications,
  subject,
  isViewer,
  outerDialogControl,
}: {
  verifications: SourcedVerification[]
  subject: bsky.profile.AnyProfileView
  isViewer: boolean
  outerDialogControl: Dialog.DialogControlProps
}) {
  if (verifications.length === 0) return null

  const sections = [
    {
      key: 'own',
      title: <Trans>Verified by:</Trans>,
      items: verifications.filter(v => v.source === 'own'),
    },
    {
      key: 'external',
      title: <Trans>Verified elsewhere by:</Trans>,
      items: verifications.filter(v => v.source === 'external'),
    },
  ].filter(section => section.items.length > 0)

  return (
    <View style={[a.pb_xl, a.gap_xl]}>
      {sections.map(section => (
        <View key={section.key} style={[a.gap_md]}>
          <SectionTitle>{section.title}</SectionTitle>
          <View style={[a.gap_lg]}>
            {section.items.map(v => (
              <VerifierCard
                key={v.uri}
                verification={v}
                subject={subject}
                outerDialogControl={outerDialogControl}
              />
            ))}
          </View>
        </View>
      ))}

      {verifications.some(v => !v.isValid) && isViewer && (
        <Admonition type="warning">
          <Trans>Some of your verifications are invalid.</Trans>
        </Admonition>
      )}
    </View>
  )
}

function SectionTitle({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}

function VerifierCard({
  verification,
  subject,
  outerDialogControl,
}: {
  verification: SourcedVerification
  subject: bsky.profile.AnyProfileView
  outerDialogControl: Dialog.DialogControlProps
}) {
  const t = useTheme()
  const {_, i18n} = useLingui()
  const {currentAccount} = useSession()
  const moderationOpts = useModerationOpts()
  const {data: profile, error} = useProfileQuery({did: verification.issuer})
  const verificationRemovePromptControl = useDialogControl()
  const canAdminister = verification.issuer === currentAccount?.did

  // Our verifications arrive from the backlink index without a body (empty
  // createdAt), so fetch the record here to recover the date and, where that has
  // not been done yet, check that the frozen names still match the subject's.
  const needsEnrichment = !verification.createdAt
  const {data: record} = useVerificationRecordQuery({
    uri: verification.uri,
    enabled: needsEnrichment,
  })
  const createdAt = verification.createdAt || record?.createdAt
  const isValid = needsEnrichment
    ? record
      ? verification.isValid &&
        (CHECK_VERIFIED_NAMES || matchesVerifiedNames(record, subject))
      : verification.isValid
    : verification.isValid

  return (
    <View
      style={{
        opacity: isValid ? 1 : 0.5,
      }}>
      <ProfileCard.Outer>
        <ProfileCard.Header>
          {error ? (
            <>
              <ProfileCard.AvatarPlaceholder />
              <View style={[a.flex_1]}>
                <Text
                  style={[a.text_md, a.font_semi_bold, a.leading_snug]}
                  numberOfLines={1}>
                  <Trans>Unknown verifier</Trans>
                </Text>
                <Text
                  emoji
                  style={[a.leading_snug, t.atoms.text_contrast_medium]}
                  numberOfLines={1}>
                  {verification.issuer}
                </Text>
              </View>
            </>
          ) : profile && moderationOpts ? (
            <>
              <ProfileCard.Link
                profile={profile}
                style={[a.flex_row, a.align_center, a.gap_sm, a.flex_1]}
                onPress={() => {
                  outerDialogControl.close()
                }}>
                <ProfileCard.Avatar
                  profile={profile}
                  moderationOpts={moderationOpts}
                  disabledPreview
                />
                <View style={[a.flex_1]}>
                  <ProfileCard.Name
                    profile={profile}
                    moderationOpts={moderationOpts}
                  />
                  <Text
                    emoji
                    style={[a.leading_snug, t.atoms.text_contrast_medium]}
                    numberOfLines={1}>
                    {createdAt
                      ? i18n.date(new Date(createdAt), {
                          dateStyle: 'long',
                        })
                      : null}
                  </Text>
                </View>
              </ProfileCard.Link>
              {canAdminister && (
                <View>
                  <Button
                    label={_(msg`Remove verification`)}
                    size="small"
                    variant="outline"
                    color="negative"
                    shape="round"
                    onPress={() => {
                      verificationRemovePromptControl.open()
                    }}>
                    <ButtonIcon icon={TrashIcon} />
                  </Button>
                </View>
              )}
            </>
          ) : (
            <>
              <ProfileCard.AvatarPlaceholder />
              <ProfileCard.NameAndHandlePlaceholder />
            </>
          )}
        </ProfileCard.Header>
      </ProfileCard.Outer>

      <VerificationRemovePrompt
        control={verificationRemovePromptControl}
        profile={subject}
        verifications={[verification]}
        onConfirm={() => outerDialogControl.close()}
      />
    </View>
  )
}
