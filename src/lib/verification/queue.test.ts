import {
  buildQueue,
  buildTakeover,
  fetchIssuedVerifications,
  type IssuedVerification,
} from './queue'
import {type IssuedStatement, type VerifierRights} from './statement'

const mockList = jest.fn()
jest.mock('./repo', () => ({
  listRepoRecords: (...args: unknown[]) => mockList(...args) as unknown,
}))

const NOW = new Date('2026-12-30T12:00:00.000Z')
const VIEWER = 'did:plc:viewer'
const OTHER = 'did:plc:other'
const LENA = 'did:plc:lena'

const all: VerifierRights = {
  source: 'own',
  organization: true,
  publicBody: true,
  isOwner: false,
}
const peopleOnly: VerifierRights = {
  ...all,
  organization: false,
  publicBody: false,
}

const lena = {did: LENA, handle: 'lena.example.com', displayName: 'Lena'}
const names = {handle: lena.handle, displayName: 'Lena'}

let count = 0
function verification({
  statement,
  ...overrides
}: Partial<Omit<IssuedVerification, 'statement'>> & {
  statement?: Partial<IssuedStatement>
} = {}): IssuedVerification {
  const issuer = overrides.issuer ?? OTHER
  const createdAt = overrides.createdAt ?? '2026-12-01T00:00:00.000Z'
  return {
    issuer,
    uri: `at://${issuer}/app.bsky.graph.verification/${count++}`,
    subject: LENA,
    names,
    createdAt,
    ...overrides,
    ...(statement && {
      statement: {
        kind: 'person',
        issuer,
        byOwner: false,
        createdAt,
        ...statement,
      },
    }),
  }
}

function queue(
  verifications: IssuedVerification[],
  overrides: Partial<Parameters<typeof buildQueue>[0]> = {},
) {
  return buildQueue({
    verifications,
    profiles: new Map([[LENA, lena]]),
    verifiers: {[VIEWER]: all, [OTHER]: all},
    revoked: new Set(),
    viewer: VIEWER,
    viewerRights: all,
    now: NOW,
    ...overrides,
  })
}

const renamed = {names: {...names, displayName: 'Lea'}}

describe('buildQueue', () => {
  it('is empty when all is well', () => {
    expect(queue([verification()])).toEqual([])
  })

  it('has accounts whose name changed, with what they were verified as', () => {
    const mine = verification({
      ...renamed,
      issuer: VIEWER,
      statement: {kind: 'officeHolder', title: 'MdB'},
    })
    expect(queue([mine])).toEqual([
      {
        subject: LENA,
        mine: [mine.uri],
        reason: 'renamed',
        names: renamed.names,
        statement: {kind: 'officeHolder', title: 'MdB', isDisputed: false},
      },
    ])
  })

  it('leaves out those someone verified under the new name', () => {
    expect(queue([verification(renamed), verification()])).toEqual([])
  })

  it('leaves out renamed accounts on our own lists', () => {
    const verifiers = {[VIEWER]: all, [LENA]: peopleOnly}
    expect(queue([verification(renamed)], {verifiers})).toEqual([])
  })

  it('has renamed accounts on lists of others', () => {
    const verifiers = {[LENA]: {...peopleOnly, source: 'external' as const}}
    expect(queue([verification(renamed)], {verifiers})).toHaveLength(1)
  })

  it('leaves out withdrawn accounts and those that are gone', () => {
    const verifications = [verification(renamed)]
    expect(queue(verifications, {revoked: new Set([LENA])})).toEqual([])
    expect(queue(verifications, {profiles: new Map()})).toEqual([])
  })

  it('has accounts our verifiers disagree on', () => {
    const verifications = [
      verification({statement: {kind: 'organization'}}),
      verification({issuer: VIEWER, statement: {kind: 'person'}}),
    ]
    expect(queue(verifications)).toMatchObject([
      {
        reason: 'disputed',
        statement: {isDisputed: true},
        opinions: [{kind: 'organization'}, {kind: 'person'}],
      },
    ])
  })

  it('has accounts due for another look, but keeps quiet before', () => {
    const due = {reviewOn: '2026-12-30T00:00:00.000Z'}
    const later = {reviewOn: '2027-03-01T00:00:00.000Z'}
    expect(queue([verification({statement: due})])).toMatchObject([
      {reason: 'due'},
    ])
    expect(queue([verification({statement: later})])).toEqual([])
  })

  it('is satisfied when anyone looked since', () => {
    expect(
      queue([
        verification({statement: {reviewOn: '2026-12-30T00:00:00.000Z'}}),
        verification({
          issuer: VIEWER,
          createdAt: '2026-12-30T08:00:00.000Z',
          statement: {},
        }),
      ]),
    ).toEqual([])
  })

  it('has only what the viewer may settle', () => {
    const verifications = [
      verification({...renamed, statement: {kind: 'organization'}}),
    ]
    expect(queue(verifications, {viewerRights: peopleOnly})).toEqual([])
    expect(
      queue([verification(renamed)], {viewerRights: peopleOnly}),
    ).toHaveLength(1)
  })
})

describe('buildTakeover', () => {
  function takeover(
    verifications: IssuedVerification[],
    others: IssuedVerification[] = [],
    viewerRights = all,
  ) {
    return buildTakeover({
      verifications,
      others,
      profiles: new Map([[LENA, lena]]),
      revoked: new Set(),
      viewer: VIEWER,
      viewerRights,
    })
  }

  it('has what nobody else vouches for', () => {
    expect(takeover([verification()])).toMatchObject([
      {subject: LENA, isUnchanged: true, mine: []},
    ])
    expect(
      takeover([verification()], [verification({issuer: VIEWER})]),
    ).toEqual([])
  })

  it('has what others vouch for in a lesser way, or under old names', () => {
    const mine = verification({issuer: VIEWER})
    const office = {kind: 'officeHolder', title: 'MdB'} as const
    expect(takeover([verification({statement: office})], [mine])).toMatchObject(
      [{mine: [mine.uri], statement: office}],
    )
    expect(
      takeover([verification()], [verification({issuer: VIEWER, ...renamed})]),
    ).toHaveLength(1)
  })

  it('does not second-guess the owner', () => {
    const byOwner = verification({
      issuer: 'did:plc:owner',
      statement: {kind: 'person', byOwner: true},
    })
    expect(
      takeover([verification({statement: {kind: 'organization'}})], [byOwner]),
    ).toEqual([])
  })

  it('tells renamed accounts, which need a closer look', () => {
    expect(takeover([verification(renamed)])).toMatchObject([
      {isUnchanged: false, names: renamed.names},
    ])
  })

  it('has only what the viewer may state', () => {
    const organization = verification({statement: {kind: 'organization'}})
    expect(takeover([organization], [], peopleOnly)).toEqual([])
  })
})

describe('fetchIssuedVerifications', () => {
  const record = {...names, subject: LENA, createdAt: '2026-12-01T00:00:00Z'}
  const statement = {
    subject: LENA,
    kind: 'organization',
    createdAt: '2026-12-01T00:00:00Z',
  }

  it('joins verifications with their statements', async () => {
    mockList.mockResolvedValue([
      [
        {uri: 'at://x/1', rkey: '1', value: record},
        {uri: 'at://x/2', rkey: '2', value: record},
        {uri: 'at://x/3', rkey: '3', value: {...record, subject: OTHER}},
        {uri: 'at://x/4', rkey: '4', value: null},
      ],
      [
        {uri: 'at://x/1', rkey: '1', value: statement},
        {uri: 'at://x/9', rkey: '9', value: statement},
      ],
    ])
    const issued = await fetchIssuedVerifications(OTHER, all, NOW)
    // Neither its own nor the broken one
    expect(issued.map(v => [v.uri, v.statement?.kind])).toEqual([
      ['at://x/1', 'organization'],
      ['at://x/2', undefined],
    ])
  })

  it('drops statements beyond the rights of the issuer', async () => {
    mockList.mockResolvedValue([
      [{uri: 'at://x/1', rkey: '1', value: record}],
      [{uri: 'at://x/1', rkey: '1', value: statement}],
    ])
    const [issued] = await fetchIssuedVerifications(OTHER, peopleOnly, NOW)
    expect(issued.statement).toBeUndefined()
  })
})
