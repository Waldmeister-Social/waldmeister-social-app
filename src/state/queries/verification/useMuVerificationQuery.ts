import {type Client} from '@atproto/lex'
import {type DatetimeString} from '@atproto/syntax'
import {
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {CHECK_VERIFIED_NAMES} from '#/lib/constants'
import {getVerificationBacklinks} from '#/lib/verification/constellation'
import {fetchVerificationRecord} from '#/lib/verification/record'
import {type ListVerification} from '#/lib/verification/sources'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {ensureTrustedVerifiers} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {useAppviewClient} from '#/state/session'

export type MuVerification = ListVerification

const muVerificationQueryKeyRoot = 'mu-verification'
export const createMuVerificationQueryKey = (did: string) =>
  createQueryKey(muVerificationQueryKeyRoot, {did})

/**
 * The query behind `useMuVerificationQuery`, for code that needs the answer
 * outside a render (the composer, before attaching a tile).
 */
export function muVerificationQueryOptions(
  qc: QueryClient,
  appviewClient: Client,
  did: string | undefined,
) {
  return queryOptions<MuVerification>({
    queryKey: createMuVerificationQueryKey(did ?? ''),
    staleTime: STALE.MINUTES.FIVE,
    queryFn: async () => {
      const trusted = await ensureTrustedVerifiers(qc, appviewClient)
      const backlinks = did ? await getVerificationBacklinks(did) : []
      const verifications: MuVerification['verifications'] = []
      for (const {issuer, uri} of backlinks) {
        const source = trusted[issuer]
        // Nobody vouches for themselves, whatever they may do for others.
        if (!source || issuer === did) continue
        const verification = {
          issuer,
          uri,
          source,
          isValid: true,
          createdAt: '' as DatetimeString,
        }
        if (!CHECK_VERIFIED_NAMES) {
          verifications.push(verification)
          continue
        }
        const record = await fetchVerificationRecord(uri)
        // The backlink index can lag behind a deleted or edited record.
        if (!record || record.subject !== did) continue
        verifications.push({
          ...verification,
          createdAt: record.createdAt as DatetimeString,
          names: {handle: record.handle, displayName: record.displayName},
        })
      }
      return {
        verifications,
        isVerifier: !!did && did in trusted,
        verifierSource: did ? trusted[did] : undefined,
      }
    },
  })
}

export function useMuVerificationQuery({did}: {did?: string}) {
  const qc = useQueryClient()
  const appviewClient = useAppviewClient()
  return useQuery({
    ...muVerificationQueryOptions(qc, appviewClient, did),
    enabled: !!did,
  })
}
