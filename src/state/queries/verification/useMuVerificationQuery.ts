import {type Client} from '@atproto/lex'
import {type DatetimeString} from '@atproto/syntax'
import {
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {BLUESKY_VERIFIER_DIDS, CHECK_VERIFIED_NAMES} from '#/lib/constants'
import {
  getVerificationBacklinks,
  type VerificationBacklink,
} from '#/lib/verification/constellation'
import {
  recallVerification,
  rememberVerification,
} from '#/lib/verification/memory'
import {
  fetchStatement,
  fetchVerificationRecord,
} from '#/lib/verification/record'
import {
  type BlueskyVerification,
  type ListVerification,
} from '#/lib/verification/sources'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {ensureRevokedDids} from '#/state/queries/verification/useRevokedDidsQuery'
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
      const isRevoked = !!did && (await ensureRevokedDids(qc)).has(did)
      const backlinks = did ? await getVerificationBacklinks(did) : []
      // We trust those on our own lists, whatever they call themselves
      const checkNames =
        CHECK_VERIFIED_NAMES && !(did && trusted[did]?.source === 'own')

      async function read({
        issuer,
        uri,
      }: VerificationBacklink): Promise<
        MuVerification['verifications'][number] | undefined
      > {
        const rights = trusted[issuer]
        if (!did || !rights) return undefined
        const [statement, record] = await Promise.all([
          rights.source === 'own' && !isRevoked
            ? fetchStatement(uri, {subject: did, rights}).catch(e => {
                // Still verified, just not known as what
                logger.error('Failed to read a verification statement', {
                  safeMessage: e as unknown,
                })
                return undefined
              })
            : undefined,
          checkNames ? fetchVerificationRecord(uri) : undefined,
        ])
        // The backlink index can lag behind a deleted or edited record.
        if (checkNames && record?.subject !== did) return undefined
        return {
          issuer,
          uri,
          source: rights.source,
          isValid: !(isRevoked && rights.source === 'own'),
          createdAt: (record?.createdAt ?? '') as DatetimeString,
          ...(statement && {
            statement: {...statement, issuer, byOwner: rights.isOwner},
          }),
          ...(record && {
            names: {handle: record.handle, displayName: record.displayName},
          }),
        }
      }

      // Nobody vouches for themselves, whatever they may do for others.
      const byOthers = backlinks.filter(({issuer}) => issuer !== did)
      const [verifications, bluesky] = await Promise.all([
        Promise.all(byOthers.map(read)),
        Promise.all(
          byOthers
            .filter(({issuer}) => BLUESKY_VERIFIER_DIDS.has(issuer))
            .map(backlink => readBluesky(backlink, did)),
        ),
      ])
      const answer: MuVerification = {
        verifications: verifications.filter(v => v !== undefined),
        ...(isRevoked && {isRevoked}),
        isVerifier: !!did && did in trusted,
        rights: did ? trusted[did] : undefined,
        bluesky: {
          verifications: bluesky.filter(v => v !== undefined),
          isVerifier: !!did && BLUESKY_VERIFIER_DIDS.has(did),
        },
      }
      if (did) rememberVerification(did, answer)
      return answer
    },
  })
}

async function readBluesky(
  {issuer, uri}: VerificationBacklink,
  subject: string | undefined,
): Promise<BlueskyVerification['verifications'][number] | undefined> {
  try {
    const record = await fetchVerificationRecord(uri)
    if (!record || record.subject !== subject) return undefined
    const {handle, displayName, createdAt} = record
    return {issuer, uri, createdAt, names: {handle, displayName}}
  } catch (e) {
    // No reason to go without what our own verifiers say
    logger.error('Failed to read a verification by Bluesky', {
      safeMessage: e,
    })
    return undefined
  }
}

export function useMuVerificationQuery({did}: {did?: string}) {
  const qc = useQueryClient()
  const appviewClient = useAppviewClient()
  return useQuery({
    ...muVerificationQueryOptions(qc, appviewClient, did),
    enabled: !!did,
    placeholderData: () => (did ? recallVerification(did) : undefined),
  })
}
