import {useQuery} from '@tanstack/react-query'

import {
  fetchVerificationRecord,
  type VerificationRecord,
} from '#/lib/verification/record'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'

const verificationRecordQueryKeyRoot = 'verification-record'

/**
 * Fetches the body of an `app.bsky.graph.verification` record from the issuer's
 * repo. The Constellation backlink index only gives us the record's identity,
 * so this is how we recover `createdAt` and the frozen handle/displayName needed
 * to compute validity. Only enabled where we actually need the body (the
 * verifications dialog), so we don't pay for it on every badge.
 */
export function useVerificationRecordQuery({
  uri,
  enabled,
}: {
  uri: string
  enabled: boolean
}) {
  return useQuery<VerificationRecord>({
    queryKey: createQueryKey(verificationRecordQueryKeyRoot, {uri}),
    enabled: enabled && !!uri,
    staleTime: STALE.MINUTES.FIVE,
    queryFn: async () => {
      const record = await fetchVerificationRecord(uri)
      if (!record) throw new Error('Verification record not found')
      return record
    },
  })
}
