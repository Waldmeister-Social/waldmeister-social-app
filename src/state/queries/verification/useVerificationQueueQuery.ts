import {type Client} from '@atproto/lex'
import {type DidString} from '@atproto/syntax'
import {type QueryClient, useQuery, useQueryClient} from '@tanstack/react-query'

import {
  buildQueue,
  buildTakeover,
  fetchIssuedVerifications,
  type IssuedVerification,
  type QueueItem,
  type TakeoverItem,
} from '#/lib/verification/queue'
import {type VerifierRights} from '#/lib/verification/statement'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {ensureRevokedDids} from '#/state/queries/verification/useRevokedDidsQuery'
import {
  ensureTrustedVerifiers,
  useVerifierRights,
} from '#/state/queries/verification/useTrustedVerifiersQuery'
import {useAppviewClient, useSession} from '#/state/session'
import {resolveDidAndPds} from '#/state/session/resolve-pds'
import {app} from '#/lexicons'

type ProfileView = app.bsky.actor.defs.ProfileViewDetailed

/** `getProfiles` takes no more at once. */
const PROFILES_PER_REQUEST = 25

const verificationQueueQueryKeyRoot = 'verification-queue'
export const createVerificationQueueQueryKey = (args: {
  /** Whose queue it is. */
  did?: string
  /**
   * Which of the two lists. Without this, a takeover of nobody yet would share
   * the key of the queue.
   */
  list: 'queue' | 'takeover'
  leaving?: string
}) => createQueryKey(verificationQueueQueryKeyRoot, args)

type QueueData = {items: WithProfile<QueueItem>[]; failed: string[]}
type TakeoverData = WithProfile<TakeoverItem>[]

/**
 * Takes an account that was just settled off the lists, without reading them all
 * again. They are read anew the next time they are opened.
 */
export function settleInVerificationQueue(qc: QueryClient, subject: string) {
  qc.setQueriesData<QueueData | TakeoverData>(
    {queryKey: [verificationQueueQueryKeyRoot]},
    prev => {
      if (!prev) return prev
      return Array.isArray(prev)
        ? prev.filter(item => item.subject !== subject)
        : {...prev, items: prev.items.filter(item => item.subject !== subject)}
    },
  )
  return invalidateVerificationQueue(qc)
}

/** Has the lists read anew the next time they are opened. */
export function invalidateVerificationQueue(qc: QueryClient) {
  return qc.invalidateQueries({
    queryKey: [verificationQueueQueryKeyRoot],
    refetchType: 'none',
  })
}

/** Reads the open lists anew if something was settled in the meantime. */
export function refreshVerificationQueue(qc: QueryClient) {
  return qc.refetchQueries({
    queryKey: [verificationQueueQueryKeyRoot],
    type: 'active',
    stale: true,
  })
}

async function fetchProfiles(
  client: Client,
  dids: string[],
): Promise<Map<string, ProfileView>> {
  const unique = [...new Set(dids)] as DidString[]
  const profiles = new Map<string, ProfileView>()
  for (let i = 0; i < unique.length; i += PROFILES_PER_REQUEST) {
    const page = await client.call(app.bsky.actor.getProfiles, {
      actors: unique.slice(i, i + PROFILES_PER_REQUEST),
    })
    for (const profile of page.profiles) profiles.set(profile.did, profile)
  }
  return profiles
}

/** What all our verifiers verified, and whose repos could not be read. */
async function fetchAllIssued(
  issuers: [string, VerifierRights][],
  now: Date,
): Promise<{verifications: IssuedVerification[]; failed: string[]}> {
  const results = await Promise.allSettled(
    issuers.map(([did, rights]) => fetchIssuedVerifications(did, rights, now)),
  )
  const verifications: IssuedVerification[] = []
  const failed: string[] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      verifications.push(...result.value)
    } else {
      failed.push(issuers[i][0])
      logger.error('Failed to read what a verifier verified', {
        safeMessage: result.reason as unknown,
      })
    }
  })
  return {verifications, failed}
}

export type WithProfile<T> = T & {profile: ProfileView}

function withProfiles<T extends {subject: string}>(
  items: T[],
  profiles: Map<string, ProfileView>,
): WithProfile<T>[] {
  return items.flatMap(item => {
    const profile = profiles.get(item.subject)
    return profile ? [{...item, profile}] : []
  })
}

/** What our verifiers need to look at, for one of them. */
export function useVerificationQueueQuery() {
  const qc = useQueryClient()
  const client = useAppviewClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const viewerRights = useVerifierRights(did)

  return useQuery<QueueData>({
    queryKey: createVerificationQueueQueryKey({did, list: 'queue'}),
    enabled: viewerRights?.source === 'own',
    staleTime: STALE.MINUTES.ONE,
    async queryFn() {
      const now = new Date()
      const verifiers = await ensureTrustedVerifiers(qc, client)
      const revoked = await ensureRevokedDids(qc)
      const own = Object.entries(verifiers).filter(
        (entry): entry is [string, VerifierRights] =>
          entry[1]?.source === 'own',
      )
      const {verifications, failed} = await fetchAllIssued(own, now)
      const profiles = await fetchProfiles(
        client,
        verifications.map(v => v.subject),
      )
      const items = buildQueue({
        verifications,
        profiles,
        verifiers,
        revoked,
        viewer: did!,
        viewerRights: viewerRights!,
        now,
      })
      return {items: withProfiles(items, profiles), failed}
    },
  })
}

/**
 * What would lose its mark without the given account's word, whether it is still
 * on our lists or not.
 */
export function useVerificationTakeoverQuery({
  leaving,
}: {
  /** Handle or DID of the account whose verifications to take over. */
  leaving: string | undefined
}) {
  const qc = useQueryClient()
  const client = useAppviewClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const viewerRights = useVerifierRights(did)

  return useQuery<TakeoverData>({
    queryKey: createVerificationQueueQueryKey({did, list: 'takeover', leaving}),
    enabled: !!leaving && viewerRights?.source === 'own',
    staleTime: STALE.MINUTES.ONE,
    async queryFn() {
      const now = new Date()
      const {did: leavingDid} = await resolveDidAndPds(leaving!)
      if (leavingDid === did) return []
      const verifiers = await ensureTrustedVerifiers(qc, client)
      const revoked = await ensureRevokedDids(qc)
      const others = Object.entries(verifiers).filter(
        (entry): entry is [string, VerifierRights] =>
          entry[1]?.source === 'own' && entry[0] !== leavingDid,
      )
      // Read what it said whatever it may still say: the viewer's rights decide
      const verifications = await fetchIssuedVerifications(
        leavingDid,
        {source: 'own', organization: true, publicBody: true, isOwner: false},
        now,
      )
      const rest = await fetchAllIssued(others, now)
      const profiles = await fetchProfiles(
        client,
        verifications.map(v => v.subject),
      )
      return withProfiles(
        buildTakeover({
          verifications,
          others: rest.verifications,
          profiles,
          revoked,
          viewer: did!,
          viewerRights: viewerRights!,
        }),
        profiles,
      )
    },
  })
}
