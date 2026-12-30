# Verification

How Waldmeister decides which mark an account gets, and how to run it.

## What the marks say

| Mark                       | Meaning                                            |
| -------------------------- | -------------------------------------------------- |
| Filled                     | verified by one of our verifiers                   |
| Outline                    | verified by others only (Bluesky, the Mu list)     |
| Blue circle                | person                                             |
| Gold square                | organization, company, association; square avatar  |
| Slate shield               | public body (square avatar) or person in office    |
| Scalloped edge             | may verify others; the color says what it is itself |

The account named by `verification.officialAccountDid` in `brand.json` is our own. It alone
has a green scalloped mark. It is verified by being named there: no verifier can add to
that or take it away, and it may verify everything.

A confirmed office or candidacy is shown on a line under the name.

## Records

- `app.bsky.graph.verification`: the verification itself, as every app knows it.
- `eu.waldmeister.graph.verification`: what the account is, with the same record key
  in the same repository. Without the first record it means nothing. When it ends
  (`validUntil`) or is deleted, the account is verified as a person.

Anyone can write either record, so the rules apply when reading
(`src/lib/verification/statement.ts`):

- A statement beyond what its issuer may verify does not count.
- The owner of the verifier lists has the last word. Otherwise all have to agree, or
  the account is shown as a person.
- Nobody vouches for themselves.

- `eu.waldmeister.graph.revocation`: withdraws everything our verifiers gave an
  account. The record key is the DID of the account. Only those in the repository of
  the official account count. Apps notice within an hour.

## When an account changes its name

A verification holds for the handle and display name the account had at the time.
After a change, the mark is paused until a verifier confirms the account again
(`checkNames` in `brand.json`). Emoji, case, spaces and punctuation in the display
name do not matter (`src/lib/verification/names.ts`).

**Members of our own lists are exempt**: they are trusted as they are, and keep their
scalloped mark by being on the list. Verifications from the Mu list are checked, too.
Those from Bluesky follow Bluesky's own rules.

The account is told in the app, both before it changes its name and after. Others only
see that there is no mark. The old name is shown to verifiers alone, but it is not a
secret: the verification record, which anyone can read, contains it until it is replaced
or removed.

## Checking verifications

Settings > "Check verifications" (`/settings/verifications`) is there for members of our
own lists and the official account. It is read from the repositories of all our
verifiers whenever it is opened, and shows each only what they may settle:

- **Name changed**: confirm it if it is still the same person or organization.
- **Verifiers disagree**: all have to say the same, or the official account decides.
- **Due for another look**: someone set a date to check again (`reviewOn`), such as the
  day of an election. The mark stays in the meantime.

Whoever confirms writes a verification of their own. The earlier one stays where it is,
as only its issuer can delete it.

The official account can also withdraw all verifications of an account from the menu on
its profile, and allow them again there. Verifying the account does so as well.

## Who may verify what

Three settings under `verification` in `src/config/brand.json` name lists
(`app.bsky.graph.list`). Members may verify:

| Setting                        | People | Organizations | Public bodies, offices, candidacies |
| ------------------------------ | ------ | ------------- | ----------------------------------- |
| `ownVerifierListUris`          | yes    |               |                                     |
| `organizationVerifierListUris` | yes    | yes           |                                     |
| `publicBodyVerifierListUris`   | yes    |               | yes                                 |

Someone may be on several lists. **The account that owns a list may verify
everything**, so only name lists of accounts you control.

To set one up, create a list in the app, copy its link
(`https://.../profile/<did>/lists/<key>`), and add
`at://<did>/app.bsky.graph.list/<key>` to the setting. That takes a deploy. Adding
and removing members later does not; apps notice within an hour.

Removing someone from a list also withdraws everything they verified under it. Have
someone else take it over first, or afterwards: enter the handle under "Take over
verifications" on the page above. It shows what nobody else vouches for.

## Verifications by Bluesky

Only Bluesky's own AppView tells the app whom Bluesky and the verifiers it trusts have
verified. We use another one, so the app reads their records itself, for the accounts in
`blueskyVerifierDids` in `brand.json`. Bluesky does not publish who these are, so new
ones have to be added there by hand: `verification.trustedVerifierStatus` of the
account's profile on `public.api.bsky.app` has to be `valid`.

They only count for the mark beside a name. They are not part of our trust root, which
also decides whose minis run. Withdrawing our verifications stops an account's minis,
too, unless it is on one of our lists.

## Showing marks at once

What verified accounts were last known as is remembered on the device
(`src/lib/verification/memory.ts`) and shown until the current answer is in. It decides
nothing else.

## Team members

The list in `teamListUri` in `brand.json` names the people behind the app. Their
profile and its preview say "Team Waldmeister" under the name, followed by the office or
role our verifiers confirmed, if any. Posts leave the team out, so that what members
write does not look like a statement of ours. Changes to the list show within an hour.

This is separate from verification: being on the team does not allow anyone to verify
others, and those who may verify others need not be on the team. No verifier can enter
the same words as a role (`isReservedTitle`).
