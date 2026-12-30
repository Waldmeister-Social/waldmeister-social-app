import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {Plural, Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {useQueryClient} from '@tanstack/react-query'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {type QueueReason} from '#/lib/verification/queue'
import {logger} from '#/logger'
import {useVerifierRights} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {useVerificationCreateMutation} from '#/state/queries/verification/useVerificationCreateMutation'
import {
  refreshVerificationQueue,
  useVerificationQueueQuery,
  useVerificationTakeoverQuery,
} from '#/state/queries/verification/useVerificationQueueQuery'
import {type StatementInput} from '#/state/queries/verification/writes'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {At_Stroke2_Corner0_Rounded as AtIcon} from '#/components/icons/At'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {VerificationCreatePrompt} from '#/components/verification/VerificationCreatePrompt'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'
import {QueueCard} from './QueueCard'
import {toStatementInput} from './toStatementInput'

const brandName = BRAND.name

/** How many accounts to take over at a time, each a write and a card. */
const TAKEOVER_PAGE_SIZE = 25

const REASONS: QueueReason[] = ['renamed', 'disputed', 'due']

type Edited = {
  profile: bsky.profile.AnyProfileView
  initial: StatementInput
}

type Props = NativeStackScreenProps<CommonNavigatorParams, 'VerificationQueue'>
/** Where our verifiers see which accounts need another look. */
export function VerificationQueueScreen({}: Props) {
  const {currentAccount} = useSession()
  const rights = useVerifierRights(currentAccount?.did)
  const [edited, setEdited] = useState<Edited>()
  const qc = useQueryClient()

  return (
    <Layout.Screen testID="verificationQueueScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Check verifications</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.p_xl, a.gap_3xl]}>
          {rights?.source === 'own' ? (
            <>
              <Queue onEdit={setEdited} />
              <Takeover onEdit={setEdited} />
            </>
          ) : (
            <Text style={[a.text_md, a.leading_snug]}>
              <Trans>Only verifiers for {brandName} can use this page.</Trans>
            </Text>
          )}
        </View>
      </Layout.Content>
      {edited && (
        <EditPrompt
          key={edited.profile.did}
          edited={edited}
          onClose={() => {
            setEdited(undefined)
            // Verifiers may still disagree
            void refreshVerificationQueue(qc)
          }}
        />
      )}
    </Layout.Screen>
  )
}

/**
 * Opens as soon as it is there. Kept outside the cards, as a card goes away when
 * its account is settled, which would take the closing dialog with it.
 */
function EditPrompt({edited, onClose}: {edited: Edited; onClose: () => void}) {
  const control = useDialogControl()
  useEffect(() => {
    control.open()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <VerificationCreatePrompt
      control={control}
      profile={edited.profile}
      initial={edited.initial}
      onClose={onClose}
    />
  )
}

function Queue({onEdit}: {onEdit: (edited: Edited) => void}) {
  const {t: l} = useLingui()
  const {data, isError} = useVerificationQueueQuery()

  if (isError) {
    return (
      <Admonition type="error">
        <Trans>Could not load the list. Please try again later.</Trans>
      </Admonition>
    )
  }
  if (!data) return <Loading />

  const headings: Record<QueueReason, {title: string; description: string}> = {
    renamed: {
      title: l`Name changed`,
      description: l`These accounts have a new name or handle, so their check mark is paused. Confirm them if it is still the same person or organization.`,
    },
    disputed: {
      title: l`Verifiers disagree`,
      description: l`These accounts are shown as a plain person until all verifiers say the same or the official account decides.`,
    },
    due: {
      title: l`Due for another look`,
      description: l`A verifier wanted to check these accounts again by now. They keep their check mark in the meantime.`,
    },
  }

  return (
    <>
      {data.failed.length > 0 && (
        <Admonition type="warning">
          <Plural
            value={data.failed.length}
            one="The verifications of # verifier could not be loaded, so this list may be incomplete."
            other="The verifications of # verifiers could not be loaded, so this list may be incomplete."
          />
        </Admonition>
      )}
      {data.items.length === 0 && (
        <Text testID="verificationQueueEmpty" style={[a.text_md]}>
          <Trans>Nothing to check right now.</Trans>
        </Text>
      )}
      {REASONS.map(reason => {
        const items = data.items.filter(item => item.reason === reason)
        if (items.length === 0) return null
        return (
          <Section key={reason} {...headings[reason]}>
            {items.map(item => (
              <QueueCard
                key={item.subject}
                item={item}
                previousNames={item.names}
                opinions={item.opinions}
                canConfirm={!item.statement.isDisputed}
                onEdit={() =>
                  onEdit({
                    profile: item.profile,
                    initial: toStatementInput(item.statement),
                  })
                }
              />
            ))}
          </Section>
        )
      })}
    </>
  )
}

/** Vouching for what somebody verified who leaves the team, or already did. */
function Takeover({onEdit}: {onEdit: (edited: Edited) => void}) {
  const {t: l} = useLingui()
  const [handle, setHandle] = useState('')
  const [leaving, setLeaving] = useState<string>()
  const {data, isError, isFetching} = useVerificationTakeoverQuery({leaving})
  const {mutateAsync: create} = useVerificationCreateMutation()
  const [isConfirming, setIsConfirming] = useState(false)

  const shown = data?.slice(0, TAKEOVER_PAGE_SIZE) ?? []
  const confirmable = shown.filter(
    item => item.isUnchanged && !item.statement.isDisputed,
  )

  const onSubmit = () => {
    const cleaned = handle.trim().replace(/^@/, '').toLowerCase()
    if (cleaned) setLeaving(cleaned)
  }

  const onConfirmAll = async () => {
    setIsConfirming(true)
    let failed = 0
    // One after the other, as they all go to the user's own repo
    for (const item of confirmable) {
      try {
        await create({
          profile: item.profile,
          statement: toStatementInput(item.statement),
          replaces: item.mine,
        })
      } catch (e) {
        failed++
        logger.error('Failed to take over a verification', {safeMessage: e})
      }
    }
    setIsConfirming(false)
    if (failed > 0) {
      Toast.show(l`Some accounts could not be confirmed, please try again.`, {
        type: 'error',
      })
    } else {
      Toast.show(l`Accounts confirmed`)
    }
  }

  return (
    <Section
      title={l`Take over verifications`}
      description={l`If someone stops verifying, the accounts they verified lose their check mark. Enter their handle to see which ones nobody else has confirmed. This also works after they have left.`}>
      <View style={[a.flex_row, a.gap_sm, a.align_center]}>
        <View style={[a.flex_1]}>
          <TextField.Root>
            <TextField.Icon icon={AtIcon} />
            <TextField.Input
              testID="takeoverHandle"
              label={l`Handle of the verifier`}
              value={handle}
              onChangeText={setHandle}
              onSubmitEditing={onSubmit}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </TextField.Root>
        </View>
        <Button
          testID="takeoverShow"
          label={l`Show accounts`}
          size="large"
          color="secondary"
          disabled={!handle.trim() || isConfirming}
          onPress={onSubmit}>
          <ButtonText>
            <Trans>Show</Trans>
          </ButtonText>
          {isFetching && <ButtonIcon icon={Loader} />}
        </Button>
      </View>

      {isError && (
        <Admonition type="error">
          <Trans>
            Could not load what this account verified. Check the handle.
          </Trans>
        </Admonition>
      )}
      {data?.length === 0 && (
        <Text testID="takeoverEmpty" style={[a.text_md, a.leading_snug]}>
          <Trans>
            Nothing to take over: no account you may verify depends on this
            verifier.
          </Trans>
        </Text>
      )}
      {confirmable.length > 1 && (
        <View style={[a.gap_md]}>
          <Text style={[a.text_md, a.leading_snug]}>
            <Trans>
              Look through the list first. You vouch for every account you
              confirm.
            </Trans>
          </Text>
          <Button
            testID="takeoverConfirmAll"
            label={l`Confirm all unchanged accounts shown`}
            size="small"
            color="primary"
            disabled={isConfirming}
            onPress={() => void onConfirmAll()}>
            <ButtonText>
              <Plural
                value={confirmable.length}
                one="Confirm # unchanged account"
                other="Confirm # unchanged accounts"
              />
            </ButtonText>
            {isConfirming && <ButtonIcon icon={Loader} />}
          </Button>
        </View>
      )}
      {shown.map(item => (
        <QueueCard
          key={item.subject}
          item={item}
          previousNames={item.isUnchanged ? undefined : item.names}
          canConfirm={!item.statement.isDisputed}
          isDisabled={isConfirming}
          onEdit={() =>
            onEdit({
              profile: item.profile,
              initial: toStatementInput(item.statement),
            })
          }
        />
      ))}
      {data && data.length > shown.length && (
        <Text style={[a.text_md, a.leading_snug]}>
          <Plural
            value={data.length - shown.length}
            one="# more account appears once you have confirmed some of these."
            other="# more accounts appear once you have confirmed some of these."
          />
        </Text>
      )}
    </Section>
  )
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.gap_md]}>
      <View style={[a.gap_xs]}>
        <Text role="heading" style={[a.text_lg, a.font_semi_bold]}>
          {title}
        </Text>
        <Text style={[a.leading_snug, t.atoms.text_contrast_medium]}>
          {description}
        </Text>
      </View>
      {children}
    </View>
  )
}

function Loading() {
  return (
    <View style={[a.align_center, a.py_xl]}>
      <Loader size="xl" />
    </View>
  )
}
