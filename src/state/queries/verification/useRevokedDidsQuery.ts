import {type QueryClient} from '@tanstack/react-query'

import {OFFICIAL_ACCOUNT_DID} from '#/lib/constants'
import {REVOCATION_COLLECTION} from '#/lib/verification/const'
import {listRepoRecords} from '#/lib/verification/repo'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'

const revokedDidsQueryKeyRoot = 'revoked-verifications'
export const createRevokedDidsQueryKey = () =>
  createQueryKey(revokedDidsQueryKeyRoot, {did: OFFICIAL_ACCOUNT_DID})

/**
 * The accounts from which our own account withdrew every verification our
 * verifiers gave. One list for all, read once an hour, so that looking up a
 * profile's verification costs nothing extra.
 *
 * If it cannot be read, nobody counts as revoked, and it is tried again with the
 * next profile.
 */
export async function ensureRevokedDids(qc: QueryClient): Promise<Set<string>> {
  if (!OFFICIAL_ACCOUNT_DID) return new Set()
  try {
    const dids = await qc.ensureQueryData({
      queryKey: createRevokedDidsQueryKey(),
      queryFn: async () => {
        const [records] = await listRepoRecords(OFFICIAL_ACCOUNT_DID, [
          REVOCATION_COLLECTION,
        ])
        return records.map(r => r.rkey)
      },
      staleTime: STALE.HOURS.ONE,
      revalidateIfStale: true,
    })
    return new Set(dids)
  } catch (e) {
    logger.error('Failed to load withdrawn verifications', {safeMessage: e})
    return new Set()
  }
}
