import {useMutation, useQueryClient} from '@tanstack/react-query'

import {OFFICIAL_ACCOUNT_DID} from '#/lib/constants'
import {mayState} from '#/lib/verification/statement'
import {logger} from '#/logger'
import {
  createMuVerificationQueryKey,
  type MuVerification,
} from '#/state/queries/verification/useMuVerificationQuery'
import {
  createRevokedDidsQueryKey,
  ensureRevokedDids,
} from '#/state/queries/verification/useRevokedDidsQuery'
import {ensureTrustedVerifiers} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {settleInVerificationQueue} from '#/state/queries/verification/useVerificationQueueQuery'
import {
  deleteRevocation,
  deleteStatement,
  type StatementInput,
  writeVerification,
} from '#/state/queries/verification/writes'
import {useAppviewClient, usePdsClient, useSession} from '#/state/session'
import {useAnalytics} from '#/analytics'
import type * as bsky from '#/types/bsky'

// Constellation indexes new records off the firehose with a few seconds of lag,
// so after writing we update the cache optimistically and reconcile shortly
// after. Bluesky's AppView will never reflect our verification (our issuer is
// not in its trusted set), so we no longer poll getProfile.
const CONSTELLATION_INDEX_DELAY = 8e3

export function useVerificationCreateMutation() {
  const ax = useAnalytics()
  const pdsClient = usePdsClient()
  const appviewClient = useAppviewClient()
  const qc = useQueryClient()
  const {currentAccount} = useSession()

  return useMutation({
    async mutationFn({
      profile,
      statement,
      replaces = [],
    }: {
      profile: bsky.profile.AnyProfileView
      /** What the account is. Left out, it is merely verified. */
      statement?: StatementInput
      /** URIs of the user's own verifications of the account so far. */
      replaces?: string[]
    }) {
      if (!currentAccount) {
        throw new Error('User not logged in')
      }
      if (profile.did === currentAccount.did) {
        throw new Error('Accounts cannot verify themselves')
      }
      if (profile.did === OFFICIAL_ACCOUNT_DID) {
        throw new Error('Our own account needs no verification')
      }
      const verifiers = await ensureTrustedVerifiers(qc, appviewClient)
      const rights = verifiers[currentAccount.did]
      // Nobody would honor it, so do not leave the verifier thinking otherwise
      if (statement && !(rights && mayState(rights, statement))) {
        throw new Error('Not allowed to make this statement')
      }

      const isOfficial = currentAccount.did === OFFICIAL_ACCOUNT_DID
      if (!isOfficial && (await ensureRevokedDids(qc)).has(profile.did)) {
        throw new Error('Our own account withdrew verification')
      }

      const written = await writeVerification(pdsClient, {
        repo: currentAccount.did,
        profile,
        statement,
        replaces,
      })
      await Promise.all(
        replaces.map(uri =>
          deleteStatement(pdsClient, currentAccount.did, uri),
        ),
      ).catch(e => {
        // Without its verification a statement means nothing, so this can wait
        logger.error('Failed to delete a replaced verification statement', {
          safeMessage: e as unknown,
        })
      })
      if (isOfficial) {
        // Verifying it says that it may be verified again
        await deleteRevocation(pdsClient, currentAccount.did, profile.did)
        qc.setQueryData<string[]>(createRevokedDidsQueryKey(), prev =>
          prev?.filter(did => did !== profile.did),
        )
      }
      return {...written, rights}
    },
    onSuccess({uri, createdAt, rights}, {profile, statement, replaces = []}) {
      ax.metric('verification:create', {})
      if (!currentAccount) return

      const issuer = currentAccount.did
      void settleInVerificationQueue(qc, profile.did)
      const key = createMuVerificationQueryKey(profile.did)
      qc.setQueryData<MuVerification>(key, prev => {
        const next: MuVerification = prev ?? {
          verifications: [],
          isVerifier: false,
        }
        if (next.verifications.some(v => v.uri === uri)) return next
        return {
          ...next,
          isRevoked: undefined,
          verifications: [
            {
              issuer,
              uri,
              source: rights?.source ?? 'external',
              isValid: true,
              createdAt,
              ...(statement && {
                statement: {
                  ...statement,
                  createdAt,
                  issuer,
                  byOwner: !!rights?.isOwner,
                },
              }),
            },
            ...next.verifications.filter(v => !replaces.includes(v.uri)),
          ],
        }
      })
      setTimeout(() => {
        void qc.invalidateQueries({queryKey: key})
      }, CONSTELLATION_INDEX_DELAY)
    },
  })
}
