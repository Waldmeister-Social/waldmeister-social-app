import {useMutation, useQueryClient} from '@tanstack/react-query'

import {OFFICIAL_ACCOUNT_DID} from '#/lib/constants'
import {createMuVerificationQueryKey} from '#/state/queries/verification/useMuVerificationQuery'
import {createRevokedDidsQueryKey} from '#/state/queries/verification/useRevokedDidsQuery'
import {invalidateVerificationQueue} from '#/state/queries/verification/useVerificationQueueQuery'
import {
  deleteRevocation,
  writeRevocation,
} from '#/state/queries/verification/writes'
import {usePdsClient, useSession} from '#/state/session'
import type * as bsky from '#/types/bsky'

/**
 * Withdraws every verification our verifiers gave an account, or allows them
 * again. Only counts when done by our own account.
 */
export function useVerificationRevokeMutation() {
  const pdsClient = usePdsClient()
  const qc = useQueryClient()
  const {currentAccount} = useSession()

  return useMutation({
    async mutationFn({
      profile,
      revoke,
    }: {
      profile: bsky.profile.AnyProfileView
      revoke: boolean
    }) {
      if (!currentAccount || currentAccount.did !== OFFICIAL_ACCOUNT_DID) {
        throw new Error('Only our own account can withdraw verifications')
      }
      const write = revoke ? writeRevocation : deleteRevocation
      await write(pdsClient, currentAccount.did, profile.did)
    },
    async onSuccess(_, {profile, revoke}) {
      qc.setQueryData<string[]>(createRevokedDidsQueryKey(), (prev = []) => {
        const others = prev.filter(did => did !== profile.did)
        return revoke ? [...others, profile.did] : others
      })
      void invalidateVerificationQueue(qc)
      await qc.invalidateQueries({
        queryKey: createMuVerificationQueryKey(profile.did),
      })
    },
  })
}
