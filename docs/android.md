# The Android app

| | App | Pull request build |
| --- | --- | --- |
| Application ID | `eu.waldmeister.app` | `eu.waldmeister.app.pr` |
| Icon | white mark on green | white mark on red, with the number |
| Built by | `android-release.yml`, by hand | `android-pr.yml`, for every pull request |
| Distributed as | update in the app | QR code in a comment |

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

Actions > "Android release" > "Run workflow", on the default branch, with a channel and what
is new. The version code is the number of the run, so later ones always update earlier ones.

| Channel in the app | On the server | How a version gets there |
| --- | --- | --- |
| Alpha | `alpha` | "Android release", needs a name and password |
| Beta | `beta` | "Android promote" from alpha, also a prerelease on GitHub |
| Stable | `latest` | "Android promote" from beta |

Every version starts in alpha, so each channel is at least as new as the next more stable one.
"Android release" can also put an urgent fix straight into beta.

"Android promote" does not build again: people get the very file that was tried out before.

Alpha keeps the finished app to invited people. It is no secret otherwise: the source is
public, and so are the unsigned build and the log of the workflow.

## Updates in the app

`src/features/appUpdate` reads `https://updates.waldmeister.eu/android/arm64/<channel>/info.json`
once a day, and when asked to under Settings > About. Setup of the server:
[deploy/README.md](../deploy/README.md#updateswaldmeistereu).

- Beta also gets stable versions, and alpha gets all, whichever is newest.
- The app downloads the APK and hands it to Android, which asks for confirmation. Android
  only accepts a higher version code and the same key, so the server alone cannot bring in
  another app.
- After a change to a more stable channel, nothing comes until that one is ahead of the
  installed version. Android does not go back.
- "Not now" puts a version off until the next one, unless it was released as urgent.
- The choice of channels shows alpha only after a long press on "Update channel", or to those
  who are on it. Below it, the app then shows whether the server accepts their name and password.
- The alpha password is stored on the phone and sent to the alpha directory only.
- Builds of pull requests have no updates.

Nobody gets the first version with this by itself. It has to be installed by hand once:
`https://updates.waldmeister.eu/android/arm64/latest/waldmeister.apk`.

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
