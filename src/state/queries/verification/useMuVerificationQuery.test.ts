import {type Client} from '@atproto/lex'
import {QueryClient} from '@tanstack/react-query'

import {BRAND} from '#/config/brand'
import {muVerificationQueryOptions} from './useMuVerificationQuery'

const OWN_LIST = 'at://did:plc:owner/app.bsky.graph.list/own'
const OTHER_LIST = 'at://did:plc:other/app.bsky.graph.list/other'
const SUBJECT = 'did:plc:subject'

const mockConfig = {checkNames: false}
const mockMembers: Record<string, string[]> = {}
let mockBacklinks: string[] = []
const mockRecord = jest.fn()

// The hooks' session context pulls in the whole UI; only the query is tested.
jest.mock('#/state/session', () => ({}))
jest.mock('#/lib/constants', () => ({
  TRUSTED_VERIFIER_LIST_URIS: [
    'at://did:plc:other/app.bsky.graph.list/other',
    'at://did:plc:owner/app.bsky.graph.list/own',
  ],
  OWN_VERIFIER_LIST_URIS: ['at://did:plc:owner/app.bsky.graph.list/own'],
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
jest.mock('#/lib/verification/record', () => ({
  fetchVerificationRecord: (uri: string) => mockRecord(uri) as unknown,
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
    verifierSource: 'own',
  })
  await expect(run('did:plc:theirs')).resolves.toMatchObject({
    isVerifier: true,
    verifierSource: 'external',
  })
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
