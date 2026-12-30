import {renderHook} from '@testing-library/react-native'

import type * as bsky from '#/types/bsky'
import {useMergedVerificationState} from './useMergedVerificationState'

const mockQuery = jest.fn()
jest.mock('#/lib/constants', () => ({
  INCLUDE_BLUESKY_VERIFICATIONS: true,
  OFFICIAL_ACCOUNT_DID: 'did:plc:official',
  // Not even a mistake here takes the mark away
  VERIFICATION_DENYLIST_DIDS: new Set(['did:plc:official', 'did:plc:denied']),
}))
jest.mock('#/state/queries/verification/useMuVerificationQuery', () => ({
  useMuVerificationQuery: (args: unknown) => mockQuery(args) as unknown,
}))

const byVerifier = {
  data: {
    isVerifier: false,
    verifications: [
      {
        issuer: 'did:plc:verifier',
        uri: 'at://did:plc:verifier/app.bsky.graph.verification/1',
        source: 'own',
        isValid: true,
        createdAt: '',
      },
    ],
  },
}

function run(did: string) {
  const profile = {did, handle: 'x.test'} as bsky.profile.AnyProfileView
  return renderHook(() => useMergedVerificationState({profile})).result.current
}

beforeEach(() => mockQuery.mockReset().mockReturnValue(byVerifier))

it('leaves our own account to nobody', () => {
  const state = run('did:plc:official')
  expect(state).toMatchObject({isOfficial: true, verifications: []})
  // Does not even ask what others say
  expect(mockQuery).toHaveBeenCalledWith({did: undefined})
})

it('takes no other account for ours', () => {
  expect(run('did:plc:subject')).toMatchObject({verifiedSource: 'own'})
  expect(run('did:plc:subject')?.isOfficial).toBeUndefined()
  expect(run('did:plc:denied')).toBeUndefined()
})

it('shows what Bluesky says when the AppView does not', () => {
  const lena = {
    did: 'did:plc:lena',
    handle: 'lena.example.com',
    displayName: 'Lena',
  } as bsky.profile.AnyProfileView
  const byBluesky = (displayName: string) => ({
    data: {
      isVerifier: false,
      verifications: [],
      bluesky: {
        isVerifier: false,
        verifications: [
          {
            issuer: 'did:plc:bsky',
            uri: 'at://did:plc:bsky/app.bsky.graph.verification/1',
            createdAt: '',
            names: {handle: 'lena.example.com', displayName},
          },
        ],
      },
    },
  })
  const run = () =>
    renderHook(() => useMergedVerificationState({profile: lena})).result.current
  mockQuery.mockReturnValue(byBluesky('Lena'))
  expect(run()).toMatchObject({
    verifiedStatus: 'valid',
    verifiedSource: 'external',
  })
  mockQuery.mockReturnValue(byBluesky('Someone else'))
  expect(run()).toMatchObject({verifiedStatus: 'invalid'})
})
