import {useQuery} from '@tanstack/react-query'

import {TEAM_LIST_URI} from '#/lib/constants'
import {STALE} from '#/state/queries'
import {getAllListMembers} from '#/state/queries/list-members'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'

const teamDidsQueryKeyRoot = 'team-dids'
// Kept across restarts, so that the line does not pop up under the name
export const createTeamDidsQueryKey = () =>
  createQueryKey(
    teamDidsQueryKeyRoot,
    {listUri: TEAM_LIST_URI},
    {persistedVersion: 1},
  )

/**
 * Whether the account belongs to the people behind the app, by a list only our
 * own account can change. Says nothing about whether it may verify others.
 */
export function useIsTeamMember(did: string): boolean {
  const client = useAppviewClient()
  const {data} = useQuery({
    queryKey: createTeamDidsQueryKey(),
    enabled: !!TEAM_LIST_URI,
    staleTime: STALE.HOURS.ONE,
    gcTime: Infinity,
    async queryFn(): Promise<string[]> {
      const members = await getAllListMembers(client, TEAM_LIST_URI)
      return members.map(({subject}) => subject.did)
    },
  })
  return !!data?.includes(did)
}
