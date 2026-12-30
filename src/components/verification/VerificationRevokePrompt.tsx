import {useLingui} from '@lingui/react/macro'

import {logger} from '#/logger'
import {useVerificationRevokeMutation} from '#/state/queries/verification/useVerificationRevokeMutation'
import {type DialogControlProps} from '#/components/Dialog'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {BRAND} from '#/config/brand'
import type * as bsky from '#/types/bsky'

const brandName = BRAND.name

/**
 * Lets our own account withdraw what all our verifiers gave an account, or allow
 * it again.
 */
export function VerificationRevokePrompt({
  control,
  profile,
  isRevoked,
}: {
  control: DialogControlProps
  profile: bsky.profile.AnyProfileView
  isRevoked: boolean
}) {
  const {t: l} = useLingui()
  const {mutateAsync: setRevoked} = useVerificationRevokeMutation()

  const onConfirm = async () => {
    try {
      await setRevoked({profile, revoke: !isRevoked})
      Toast.show(
        isRevoked ? l`Verification allowed again` : l`Verifications withdrawn`,
      )
    } catch (e) {
      Toast.show(l`Something went wrong, please try again.`, {type: 'error'})
      logger.error('Failed to withdraw verifications', {safeMessage: e})
    }
  }

  return (
    <Prompt.Basic
      control={control}
      title={
        isRevoked
          ? l`Allow verification again?`
          : l`Withdraw all verifications of this account?`
      }
      description={
        isRevoked
          ? l`What verifiers for ${brandName} said about this account counts again.`
          : l`The account loses its check mark from ${brandName}, whoever gave it, and verifiers cannot verify it again. You can undo this at any time. Verifications from elsewhere stay.`
      }
      onConfirm={() => void onConfirm()}
      confirmButtonCta={isRevoked ? l`Allow again` : l`Withdraw`}
      confirmButtonColor={isRevoked ? 'primary' : 'negative'}
    />
  )
}
