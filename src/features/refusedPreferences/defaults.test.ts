import {XrpcResponseError} from '@atproto/lex'

import {app} from '#/lexicons'
import {getDefaultPreferences, isPreferencesRefusal} from './defaults'

function makeError(status: number, error: string) {
  return new XrpcResponseError(
    app.bsky.actor.getPreferences.main,
    new Response(null, {status}),
    {encoding: 'application/json', body: {error, message: error}},
  )
}

describe('isPreferencesRefusal', () => {
  it('recognizes a host that asks a signed-in account to sign in', () => {
    expect(isPreferencesRefusal(makeError(401, 'AuthMissing'))).toBe(true)
  })

  it('leaves expired sessions and outages to the usual handling', () => {
    expect(isPreferencesRefusal(makeError(401, 'invalid_token'))).toBe(false)
    expect(isPreferencesRefusal(makeError(400, 'ExpiredToken'))).toBe(false)
    expect(isPreferencesRefusal(makeError(502, 'UpstreamFailure'))).toBe(false)
    expect(isPreferencesRefusal(new TypeError('Failed to fetch'))).toBe(false)
  })
})

describe('getDefaultPreferences', () => {
  it('has feeds and the filters of a new account', async () => {
    const preferences = await getDefaultPreferences()
    expect(preferences.savedFeeds.map(feed => feed.type)).toEqual([
      'timeline',
      'feed',
    ])
    expect(preferences.savedFeeds.every(feed => feed.pinned)).toBe(true)
    expect(preferences.moderationPrefs.adultContentEnabled).toBe(false)
    expect(preferences.moderationPrefs.mutedWords).toEqual([])
  })

  it('is the same every time', async () => {
    expect(await getDefaultPreferences()).toEqual(await getDefaultPreferences())
  })
})
