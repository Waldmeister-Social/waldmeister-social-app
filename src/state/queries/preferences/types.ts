import {type BskyFeedViewPreference, type BskyPreferences} from '@bsky/sdk'

export type UsePreferencesQueryResponse = Omit<
  BskyPreferences,
  'contentLabels' | 'feedViewPrefs' | 'feeds'
> & {
  feedViewPrefs: BskyFeedViewPreference & {
    lab_mergeFeedEnabled?: boolean
  }
  /**
   * User thread-view prefs, including newer fields that may not be typed yet.
   */
  threadViewPrefs: ThreadViewPreferences
  userAge: number | undefined
  /**
   * The host refused the real preferences, and these are older ones or
   * defaults - see `#/features/refusedPreferences`.
   */
  isRefused?: boolean
}

export type ThreadViewPreferences = {
  sort:
    'hotness' | 'oldest' | 'newest' | 'most-likes' | 'random' | (string & {})
  lab_treeViewEnabled?: boolean
}
