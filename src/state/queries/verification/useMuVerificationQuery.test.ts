import {type Client} from '@atproto/lex'
import {QueryClient} from '@tanstack/react-query'

import {BRAND} from '#/config/brand'
import {muVerificationQueryOptions} from './useMuVerificationQuery'

const OWN_LIST = 'at://did:plc:owner/app.bsky.graph.list/own'
const ORG_LIST = 'at://did:plc:owner/app.bsky.graph.list/org'
const GOV_LIST = 'at://did:plc:owner/app.bsky.graph.list/gov'
const OTHER_LIST = 'at://did:plc:other/app.bsky.graph.list/other'
const SUBJECT = 'did:plc:subject'

const mockConfig = {checkNames: false}
const mockMembers: Record<string, string[]> = {}
let mockBacklinks: string[] = []
const mockRecord = jest.fn()
const mockStatement = jest.fn()
const mockRevocations = jest.fn<Promise<{rkey: string}[][]>, []>()

// The hooks' session context pulls in the whole UI; only the query is tested.
jest.mock('#/state/session', () => ({}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))
jest.mock('#/lib/verification/memory', () => ({
  recallVerification: () => undefined,
  rememberVerification: jest.fn(),
}))
jest.mock('#/lib/constants', () => ({
  BLUESKY_VERIFIER_DIDS: new Set(['did:plc:bsky', 'did:plc:news']),
  OFFICIAL_ACCOUNT_DID: 'did:plc:official',
  TRUSTED_VERIFIER_LIST_URIS: [
    'at://did:plc:other/app.bsky.graph.list/other',
    'at://did:plc:owner/app.bsky.graph.list/own',
  ],
  OWN_VERIFIER_LIST_URIS: ['at://did:plc:owner/app.bsky.graph.list/own'],
  ORGANIZATION_VERIFIER_LIST_URIS: [
    'at://did:plc:owner/app.bsky.graph.list/org',
  ],
  PUBLIC_BODY_VERIFIER_LIST_URIS: [
    'at://did:plc:owner/app.bsky.graph.list/gov',
  ],
  get CHECK_VERIFIED_NAMES() {
    return mockConfig.checkNames
  },
}))
jest.mock('#/state/queries/list-members', () => ({
  getAllListMembers: (_client: unknown, uri: string) =>
    mockMembers[uri]
      ? Promise.resolve(mockMembers[uri].map(did => ({subject: {did}})))
      : Promise.reject(new Error('unavailable')),
}))
jest.mock('#/lib/verification/constellation', () => ({
  getVerificationBacklinks: () =>
    Promise.resolve(
      mockBacklinks.map(issuer => ({issuer, uri: `at://${issuer}/v/1`})),
    ),
}))
jest.mock('#/lib/verification/repo', () => ({
  listRepoRecords: () => mockRevocations(),
}))
jest.mock('#/lib/verification/record', () => ({
  fetchVerificationRecord: (uri: string) => mockRecord(uri) as unknown,
  fetchStatement: (uri: string, options: unknown) =>
    mockStatement(uri, options) as unknown,
}))

function run(did = SUBJECT) {
  const qc = new QueryClient({defaultOptions: {queries: {retry: false}}})
  return qc.fetchQuery(muVerificationQueryOptions(qc, {} as Client, did))
}

beforeEach(() => {
  mockConfig.checkNames = false
  mockMembers[OWN_LIST] = ['did:plc:ours', 'did:plc:both']
  mockMembers[OTHER_LIST] = ['did:plc:theirs', 'did:plc:both']
  mockBacklinks = []
  mockRecord.mockReset()
  mockRevocations.mockReset().mockResolvedValue([[]])
  mockStatement.mockReset().mockResolvedValue(undefined)
  mockMembers[ORG_LIST] = ['did:plc:orgs']
  mockMembers[GOV_LIST] = ['did:plc:govs']
})

it('marks each verification with whose verifier issued it', async () => {
  mockBacklinks = [
    'did:plc:ours',
    'did:plc:theirs',
    'did:plc:both',
    'did:plc:owner',
    'did:plc:other',
    'did:plc:stranger',
  ]
  const {verifications, isVerifier} = await run()
  expect(verifications.map(v => [v.issuer, v.source])).toEqual([
    ['did:plc:ours', 'own'],
    ['did:plc:theirs', 'external'],
    ['did:plc:both', 'own'],
    ['did:plc:owner', 'own'],
    ['did:plc:other', 'external'],
  ])
  expect(isVerifier).toBe(false)
  expect(mockRecord).not.toHaveBeenCalled()
})

it('says whose verifier the account is', async () => {
  await expect(run('did:plc:ours')).resolves.toMatchObject({
    isVerifier: true,
    rights: {source: 'own', organization: false, publicBody: false},
  })
  await expect(run('did:plc:theirs')).resolves.toMatchObject({
    isVerifier: true,
    rights: {source: 'external', organization: false, publicBody: false},
  })
})

it('gives each verifier the rights of their lists, and the owner all', async () => {
  const cases = {
    // On no list at all
    'did:plc:official': {organization: true, publicBody: true, isOwner: true},
    'did:plc:orgs': {organization: true, publicBody: false, isOwner: false},
    'did:plc:govs': {organization: false, publicBody: true, isOwner: false},
    'did:plc:owner': {organization: true, publicBody: true, isOwner: true},
    // Owns a list we merely trust
    'did:plc:other': {organization: false, publicBody: false, isOwner: false},
  }
  for (const [did, rights] of Object.entries(cases)) {
    const result = await run(did)
    expect(result.rights).toEqual({
      source: did === 'did:plc:other' ? 'external' : 'own',
      ...rights,
    })
  }
})

it('reads what our own verifiers say the account is, and no others', async () => {
  mockBacklinks = ['did:plc:owner', 'did:plc:theirs']
  mockStatement.mockResolvedValue({kind: 'organization', createdAt: '2026'})
  const {verifications} = await run()
  expect(verifications.map(v => v.statement)).toEqual([
    {
      kind: 'organization',
      createdAt: '2026',
      issuer: 'did:plc:owner',
      byOwner: true,
    },
    undefined,
  ])
  expect(mockStatement).toHaveBeenCalledTimes(1)
})

it('keeps the verification when the statement cannot be read', async () => {
  mockBacklinks = ['did:plc:ours']
  mockStatement.mockRejectedValue(new Error('unavailable'))
  const {verifications} = await run()
  expect(verifications).toHaveLength(1)
  expect(verifications[0].statement).toBeUndefined()
})

it('ignores accounts vouching for themselves', async () => {
  mockBacklinks = ['did:plc:ours', 'did:plc:theirs']
  const {verifications} = await run('did:plc:ours')
  expect(verifications.map(v => v.issuer)).toEqual(['did:plc:theirs'])
})

it('reads the vouched names when they are checked', async () => {
  mockConfig.checkNames = true
  mockBacklinks = ['did:plc:ours', 'did:plc:theirs', 'did:plc:both']
  mockRecord
    .mockResolvedValueOnce({
      subject: SUBJECT,
      handle: 'lena.example.com',
      displayName: 'Lena',
      createdAt: '2026-12-30T00:00:00.000Z',
    })
    // Deleted, and edited to vouch for someone else
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({subject: 'did:plc:someone', handle: 'x'})
  const {verifications} = await run()
  expect(verifications).toEqual([
    expect.objectContaining({
      issuer: 'did:plc:ours',
      createdAt: '2026-12-30T00:00:00.000Z',
      names: {handle: 'lena.example.com', displayName: 'Lena'},
    }),
  ])
})

it('does not check the names of those on our own lists', async () => {
  mockConfig.checkNames = true
  mockBacklinks = ['did:plc:both']
  const {verifications} = await run('did:plc:ours')
  expect(verifications).toHaveLength(1)
  expect(verifications[0].names).toBeUndefined()
  expect(mockRecord).not.toHaveBeenCalled()
})

it('still checks the names of those on lists of others', async () => {
  mockConfig.checkNames = true
  mockBacklinks = ['did:plc:ours']
  mockRecord.mockResolvedValue({
    subject: 'did:plc:theirs',
    handle: 'theirs.example.com',
    displayName: 'Theirs',
    createdAt: '2026-12-30T00:00:00.000Z',
  })
  const {verifications} = await run('did:plc:theirs')
  expect(verifications[0].names).toEqual({
    handle: 'theirs.example.com',
    displayName: 'Theirs',
  })
})

it('voids what our verifiers said once our own account withdrew it', async () => {
  mockRevocations.mockResolvedValue([[{rkey: SUBJECT}]])
  mockBacklinks = ['did:plc:ours', 'did:plc:theirs']
  const {verifications, isRevoked} = await run()
  expect(isRevoked).toBe(true)
  expect(verifications.map(v => [v.source, v.isValid])).toEqual([
    ['own', false],
    ['external', true],
  ])
  expect(mockStatement).not.toHaveBeenCalled()
})

it('withdraws nothing when that cannot be read', async () => {
  mockRevocations.mockRejectedValue(new Error('unavailable'))
  mockBacklinks = ['did:plc:ours']
  const {verifications} = await run()
  expect(verifications[0].isValid).toBe(true)
})

it('keeps what Bluesky says apart from our trusted verifiers', async () => {
  mockBacklinks = ['did:plc:bsky', 'did:plc:news', 'did:plc:stranger']
  mockRecord
    .mockResolvedValueOnce({
      subject: SUBJECT,
      handle: 'lena.example.com',
      displayName: 'Lena',
      createdAt: '2026-12-30T00:00:00.000Z',
    })
    // Ours must not depend on it
    .mockRejectedValueOnce(new Error('unavailable'))
  const {verifications, isVerifier, bluesky} = await run()
  expect(verifications).toEqual([])
  expect(isVerifier).toBe(false)
  expect(bluesky).toEqual({
    isVerifier: false,
    verifications: [
      expect.objectContaining({
        issuer: 'did:plc:bsky',
        names: {handle: 'lena.example.com', displayName: 'Lena'},
      }),
    ],
  })
  await expect(run('did:plc:news')).resolves.toMatchObject({
    isVerifier: false,
    bluesky: {isVerifier: true},
  })
})

it('fails rather than vouch for names it could not read', async () => {
  mockConfig.checkNames = true
  mockBacklinks = ['did:plc:ours']
  mockRecord.mockRejectedValue(new Error('unavailable'))
  await expect(run()).rejects.toThrow('unavailable')
})

it('has our lists among the trusted ones', () => {
  const {ownVerifierListUris, trustedVerifierListUris} = BRAND.verification
  expect(ownVerifierListUris.length).toBeGreaterThan(0)
  for (const uri of ownVerifierListUris) {
    expect(trustedVerifierListUris).toContain(uri)
  }
})
