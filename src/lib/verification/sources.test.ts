import {type app} from '#/lexicons'
import {
  getVerificationBadge,
  type ListVerification,
  mergeVerifications,
  OFFICIAL_STATE,
} from './sources'

type Verification = ListVerification['verifications'][number]

const ownRights = {
  source: 'own',
  organization: false,
  publicBody: false,
  isOwner: false,
} as const

const names = {handle: 'lena.example.com', displayName: 'Lena'}

function verification(overrides: Partial<Verification> = {}): Verification {
  return {
    issuer: 'did:plc:verifier',
    uri: 'at://did:plc:verifier/app.bsky.graph.verification/1',
    source: 'own',
    isValid: true,
    createdAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  }
}

function lists(...verifications: Verification[]): ListVerification {
  return {verifications, isVerifier: false}
}

function bluesky(
  overrides: Partial<app.bsky.actor.defs.VerificationState> = {},
): app.bsky.actor.defs.VerificationState {
  return {
    verifications: [
      {
        issuer: 'did:plc:bsky',
        uri: 'at://did:plc:bsky/app.bsky.graph.verification/1',
        isValid: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    verifiedStatus: 'valid',
    trustedVerifierStatus: 'none',
    ...overrides,
  }
}

describe('mergeVerifications', () => {
  it('is undefined without any verification', () => {
    expect(mergeVerifications({names})).toBeUndefined()
    expect(mergeVerifications({names, lists: lists()})).toBeUndefined()
  })

  it('tells our verifications from external ones', () => {
    expect(
      mergeVerifications({names, lists: lists(verification())}),
    ).toMatchObject({verifiedStatus: 'valid', verifiedSource: 'own'})
    expect(
      mergeVerifications({
        names,
        lists: lists(verification({source: 'external'})),
      }),
    ).toMatchObject({verifiedStatus: 'valid', verifiedSource: 'external'})
    expect(mergeVerifications({names, bluesky: bluesky()})).toMatchObject({
      verifiedStatus: 'valid',
      verifiedSource: 'external',
    })
  })

  it('goes by ours when both have verified the account, and lists all', () => {
    const merged = mergeVerifications({
      names,
      lists: lists(verification()),
      bluesky: bluesky(),
    })
    expect(merged?.verifiedSource).toBe('own')
    expect(merged?.verifications.map(v => v.source)).toEqual([
      'own',
      'external',
    ])
  })

  it('lists a record known from both once', () => {
    const {uri} = verification()
    const merged = mergeVerifications({
      names,
      lists: lists(verification()),
      bluesky: bluesky({
        verifications: [{...bluesky().verifications[0], uri}],
      }),
    })
    expect(merged?.verifications).toHaveLength(1)
    expect(merged?.verifications[0].source).toBe('own')
  })

  it('does not count a verification for other names', () => {
    const renamed = lists(
      verification({names: {...names, displayName: 'Someone else'}}),
    )
    const alone = mergeVerifications({names, lists: renamed})
    expect(alone).toMatchObject({verifiedStatus: 'invalid'})
    expect(alone?.verifiedSource).toBeUndefined()
    expect(alone?.verifications).toHaveLength(1)
    // Bluesky's still holds, but as an external one
    expect(
      mergeVerifications({names, lists: renamed, bluesky: bluesky()}),
    ).toMatchObject({verifiedStatus: 'valid', verifiedSource: 'external'})
  })

  it('keeps a verification when the name was only decorated', () => {
    expect(
      mergeVerifications({
        names: {...names, displayName: 'Lena 🌲'},
        lists: lists(verification({names})),
      }),
    ).toMatchObject({verifiedStatus: 'valid', verifiedSource: 'own'})
  })

  it('says whose verifier an account is', () => {
    expect(
      mergeVerifications({
        names,
        lists: {verifications: [], isVerifier: true, rights: ownRights},
      }),
    ).toMatchObject({trustedVerifierStatus: 'valid', verifierSource: 'own'})
    expect(
      mergeVerifications({
        names,
        bluesky: bluesky({trustedVerifierStatus: 'valid'}),
      }),
    ).toMatchObject({
      trustedVerifierStatus: 'valid',
      verifierSource: 'external',
    })
  })
})

describe('getVerificationBadge', () => {
  it.each([
    [{}, undefined],
    [{verifiedSource: 'own'}, {source: 'own', verifier: false}],
    [{verifiedSource: 'external'}, {source: 'external', verifier: false}],
    [{verifierSource: 'own'}, {source: 'own', verifier: true}],
    [{verifierSource: 'external'}, {source: 'external', verifier: true}],
    [
      {verifierSource: 'own', verifiedSource: 'external'},
      {source: 'own', verifier: true},
    ],
    // Verified by us, a verifier elsewhere only
    [
      {verifierSource: 'external', verifiedSource: 'own'},
      {source: 'own', verifier: false},
    ],
  ] as const)('marks %j as %j', (state, expected) => {
    const badge = getVerificationBadge(state)
    if (expected) expect(badge).toEqual({category: 'person', ...expected})
    else expect(badge).toBeUndefined()
  })
})

describe('categories', () => {
  const statement = {
    kind: 'publicBody',
    createdAt: '2026-12-30T00:00:00.000Z',
    issuer: 'did:plc:verifier',
    byOwner: false,
  } as const

  function badgeOf(state: ReturnType<typeof mergeVerifications>) {
    return state && getVerificationBadge(state)
  }

  it('shows what our verifiers say an account is', () => {
    const merged = mergeVerifications({
      names,
      lists: lists(verification({statement})),
    })
    expect(badgeOf(merged)).toEqual({
      category: 'public',
      source: 'own',
      verifier: false,
    })
  })

  it('keeps the category on one of our verifiers', () => {
    const merged = mergeVerifications({
      names,
      lists: {
        verifications: [verification({statement})],
        isVerifier: true,
        rights: ownRights,
      },
    })
    expect(badgeOf(merged)).toEqual({
      category: 'public',
      source: 'own',
      verifier: true,
    })
  })

  it('drops it with the verification it belongs to', () => {
    const merged = mergeVerifications({
      names,
      lists: lists(
        verification({statement, names: {...names, displayName: 'Other'}}),
      ),
      bluesky: bluesky(),
    })
    expect(merged?.statement).toBeUndefined()
    expect(badgeOf(merged)).toEqual({
      category: 'person',
      source: 'external',
      verifier: false,
    })
  })
})

it('marks our own account like no other', () => {
  expect(getVerificationBadge(OFFICIAL_STATE)).toEqual({
    category: 'official',
    source: 'own',
    verifier: true,
  })
})
