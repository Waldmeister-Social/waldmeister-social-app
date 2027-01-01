# Refused preferences

The home screen waits for the account's preferences (`app.bsky.actor.getPreferences`), which
live on its host. As of January 2027, `pds.wsocial.network` (W Social) answers that request
with `401 AuthMissing` for OAuth sessions. The Following feed (`app.bsky.feed.getTimeline`) fails
in the same way, and the own profile does not load. Custom feeds, other profiles, threads and
chat work. Passwords work, so this only concerns the web.

Instead of waiting forever, `usePreferencesQuery` then uses what it had loaded before or the
defaults of a new account, and marks them as `isRefused`. The defaults start with a feed that
loads. People are told, as their muted words and filters may not apply, and can sign in with
their password. Changes to preferences still fail, so nothing on the host is overwritten with
defaults.

Once a host answers, all of this ends by itself.
