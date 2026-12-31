# The Android app

| | App | Pull request build |
| --- | --- | --- |
| Application ID | `eu.waldmeister.app` | `eu.waldmeister.app.pr` |
| Icon | white mark on green | white mark on red, with the number |
| Built by | `android-release.yml`, by hand | `android-pr.yml`, for every pull request |
| Distributed as | prerelease on GitHub | QR code in a comment |

Both workflows build on GitHub's own runners with
`.github/actions/build-android-apk`, for arm64 only. No Expo account is involved.

## Setting it up

On your own computer, run `scripts/android-signing-keys.sh`. It creates two keys and stores
them as secrets:

- `ANDROID_KEYSTORE_*` in the environment `android-release`, which only the default branch
  may use.
- `ANDROID_PR_KEYSTORE_*` in the repo, for pull requests.

Then keep a copy of the folder it prints. **Without the release key, nobody who has the app
can update it again**, and GitHub does not give secrets back.

Nothing breaks while these are missing. Pull request builds then have the public debug key
of the Expo template.

## Releasing

Actions > "Android release" > "Run workflow", on the default branch. The APK appears under
"Releases". Its version code is the number of the run, so later ones always update earlier
ones.

## Pull request builds

- There is one pull request app on a phone at a time: installing another replaces it.
  They all have version code 1, since Android does not install a lower one over a higher.
- The APKs of all open pull requests are in one prerelease, `android-pr-builds`. The QR
  code links straight to the APK, needs no account, and stays the same for later commits.
  Anyone can download them, as the repo is public.
- Closing or merging the pull request removes its APK.
- The code of the pull request is built in a job without secrets. Only the job after it,
  which runs none of that code, signs and publishes the APK. Pull requests from forks are
  built, but not signed, published or commented on.
- Changes to documents and the server alone are not built.

## Links to waldmeister.eu

Profiles, posts, lists, feeds, hashtags, topics, starter packs and chat invites open in the
app (`intentFilters` in `app.config.js`). Everything else stays in the browser, above all the
root: signing in on the website comes back there.

Android checks on installation that `https://waldmeister.eu/.well-known/assetlinks.json`
lists the app and its key. **So the website has to be deployed first.** The app of a pull
request does not take part; turn links on in its Android settings to try them.

## Developer verification

Both application IDs are registered in the
[Android Developer Console](https://developer.android.com/developer-verification) with the
fingerprints of their keys. A new key has to be added there, and the release key also to
`bskyweb/static/.well-known/assetlinks.json`.

## Icons

`node scripts/gen-app-icons.mjs` draws them from `assets/brand/mark.svg`. Run it after
changing the mark or the default accent.

## What is missing

- **Push notifications** need a Firebase project (`google-services.json`) and a service
  that sends them. `PUSH_APP_ID` still names Mu's app.
- **Signing in** works with a password or app password. OAuth is only there on the web.
- **iOS** still has Mu's IDs.
