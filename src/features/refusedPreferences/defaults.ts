import {type Client, XrpcResponseError} from '@atproto/lex'
import {type BskyPreferences, getPreferences} from '@bsky/sdk'

import {FU_SAVED_FEED, TIMELINE_SAVED_FEED} from '#/lib/constants'

/**
 * Whether the account's host is signed in to, but keeps the preferences to
 * itself. W Social does so for OAuth sessions, see README.md.
 */
export function isPreferencesRefusal(error: unknown): boolean {
  return (
    error instanceof XrpcResponseError &&
    error.status === 401 &&
    error.error === 'AuthMissing'
  )
}

/** What an account without any preferences has, with feeds to start from. */
export async function getDefaultPreferences(): Promise<BskyPreferences> {
  /*
   * Lets the SDK interpret an empty answer, so that its defaults are not
   * repeated here. It also writes feeds back, which must not leave the app.
   */
  const empty = {call: () => Promise.resolve({preferences: []})}
  const preferences = await getPreferences(
    empty as unknown as Client,
    undefined,
    {},
  )
  return {
    ...preferences,
    /* Fixed IDs, or the home tabs would be new ones after every fetch */
    savedFeeds: [
      /* First, as such a host may refuse the timeline as well */
      {...FU_SAVED_FEED, id: 'default-for-you'},
      {...TIMELINE_SAVED_FEED, id: 'default-following'},
    ],
  }
}
