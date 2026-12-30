import {type Client} from '@atproto/lex'

import {com} from '#/lexicons'
import type * as bsky from '#/types/bsky'
import {deleteRevocation, writeRevocation, writeVerification} from './writes'

const REPO = 'did:plc:verifier'
const profile = {
  did: 'did:plc:subject',
  handle: 'lena.example.com',
  displayName: 'Lena',
} as bsky.profile.AnyProfileView

type Write = {
  $type: string
  collection: string
  rkey: string
  value?: Record<string, unknown>
}

async function write(
  options: Partial<Parameters<typeof writeVerification>[1]> = {},
) {
  const call = jest.fn().mockResolvedValue({})
  const {uri} = await writeVerification({call} as unknown as Client, {
    repo: REPO,
    profile,
    replaces: [],
    ...options,
  })
  expect(call).toHaveBeenCalledTimes(1)
  const [method, input] = call.mock.calls[0] as [
    unknown,
    {repo: string; writes: Write[]},
  ]
  expect(method).toBe(com.atproto.repo.applyWrites)
  expect(input.repo).toBe(REPO)
  return {uri, writes: input.writes}
}

it('writes a plain verification that other apps understand', async () => {
  const {uri, writes} = await write()
  expect(writes).toHaveLength(1)
  expect(writes[0]).toMatchObject({
    $type: 'com.atproto.repo.applyWrites#create',
    collection: 'app.bsky.graph.verification',
    value: {
      $type: 'app.bsky.graph.verification',
      subject: profile.did,
      handle: 'lena.example.com',
      displayName: 'Lena',
    },
  })
  // Nothing of ours in their record
  expect(Object.keys(writes[0].value!).sort()).toEqual([
    '$type',
    'createdAt',
    'displayName',
    'handle',
    'subject',
  ])
  expect(uri).toBe(`at://${REPO}/${writes[0].collection}/${writes[0].rkey}`)
})

it('puts the statement beside it, under the same key', async () => {
  const {writes} = await write({
    statement: {
      kind: 'officeHolder',
      title: 'MdB',
      validUntil: '2029-10-01T21:59:59.000Z',
    },
  })
  expect(writes).toHaveLength(2)
  expect(writes[1]).toMatchObject({
    collection: 'eu.waldmeister.graph.verification',
    rkey: writes[0].rkey,
    value: {
      subject: profile.did,
      kind: 'officeHolder',
      title: 'MdB',
      validUntil: '2029-10-01T21:59:59.000Z',
    },
  })
})

it('replaces earlier verifications in the same step', async () => {
  const {writes} = await write({
    replaces: [`at://${REPO}/app.bsky.graph.verification/3aaaaaaaaaa22`],
  })
  expect(writes[1]).toEqual({
    $type: 'com.atproto.repo.applyWrites#delete',
    collection: 'app.bsky.graph.verification',
    rkey: '3aaaaaaaaaa22',
  })
})

it('withdraws and allows again under the same key', async () => {
  const call = jest.fn().mockResolvedValue({})
  const client = {call} as unknown as Client
  const target = {
    repo: REPO,
    collection: 'eu.waldmeister.graph.revocation',
    rkey: profile.did,
  }
  await writeRevocation(client, REPO, profile.did)
  expect(call).toHaveBeenLastCalledWith(
    com.atproto.repo.putRecord,
    expect.objectContaining({
      ...target,
      record: expect.objectContaining({subject: profile.did}) as unknown,
    }),
  )
  await deleteRevocation(client, REPO, profile.did)
  expect(call).toHaveBeenLastCalledWith(com.atproto.repo.deleteRecord, target)
})
