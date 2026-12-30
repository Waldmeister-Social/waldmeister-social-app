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

Removing someone from a list also withdraws everything they verified under it.
