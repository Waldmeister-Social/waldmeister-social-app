# The Android app

| | App | Pull request build |
| --- | --- | --- |
| Application ID | `eu.waldmeister.app` | `eu.waldmeister.app.pr` |
| Icon | white mark on green | white mark on red, with the number |
| Built by | `android-release.yml`, by hand | `android-pr.yml`, for every pull request |
| Distributed as | prerelease on GitHub | QR code to Diawi in a comment |

Both workflows build on GitHub's own runners with
`.github/actions/build-android-apk`, for arm64 only. No Expo account is involved.

## Setting it up

1. **Signing keys.** On your own computer, run `scripts/android-signing-keys.sh`. It
   creates two keys and stores them as secrets:
   - `ANDROID_KEYSTORE_*` in the environment `android-release`, which only the default
     branch may use.
   - `ANDROID_PR_KEYSTORE_*` in the repo, for pull requests.

   Then keep a copy of the folder it prints. **Without the release key, nobody who has the
   app can update it again**, and GitHub does not give secrets back.
2. **Diawi.** Create an API token at <https://dashboard.diawi.com/profile/api> and store
   it: `gh secret set DIAWI_TOKEN`.

Nothing breaks while these are missing. Pull request builds then have the public debug key
of the Expo template, and the comment links to the APK on GitHub.

## Releasing

Actions > "Android release" > "Run workflow", on the default branch. The APK appears under
"Releases". Its version code is the number of the run, so later ones always update earlier
ones.

## Pull request builds

- There is one pull request app on a phone at a time: installing another replaces it.
  They all have version code 1, since Android does not install a lower one over a higher.
- Diawi limits the size, the number of installs and the lifetime of an upload, depending
  on the plan. If it refuses one, the comment says why.
- The code of the pull request is built in a job without secrets. Only the job after it,
  which runs none of that code, signs and uploads the APK. Pull requests from forks are
  built, but not signed, uploaded or commented on.
- Changes to documents and the server alone are not built.

## Icons

`node scripts/gen-app-icons.mjs` draws them from `assets/brand/mark.svg`. Run it after
changing the mark or the default accent.

## What is missing

- **Push notifications** need a Firebase project (`google-services.json`) and a service
  that sends them. `PUSH_APP_ID` still names Mu's app.
- **Links** to waldmeister.eu open in the app only after turning that on in its Android
  settings. To make it automatic, list the fingerprint of the release key in
  `bskyweb/static/.well-known/assetlinks.json`, and set `autoVerify`.
- **Signing in** works with a password or app password. OAuth is only there on the web.
- **iOS** still has Mu's IDs.
