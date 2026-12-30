import {useLingui} from '@lingui/react/macro'

import {
  type VerificationKind,
  type VerifierRights,
} from '#/lib/verification/statement'
import {BRAND} from '#/config/brand'

const brandName = BRAND.name

/** What an account can be verified as, in words. */
export function useVerificationKindStrings() {
  const {t: l} = useLingui()

  const names: Record<VerificationKind, string> = {
    person: l({message: 'Person', comment: 'What a verified account is'}),
    organization: l({
      message: 'Organization, company or association',
      comment: 'What a verified account is',
    }),
    publicBody: l({
      message: 'Public body or authority',
      comment: 'What a verified account is',
    }),
    officeHolder: l({
      message: 'Person in public office',
      comment: 'What a verified account is',
    }),
  }

  const sentences: Record<VerificationKind, string> = {
    person: l`${brandName} has verified this account.`,
    organization: l`${brandName} has verified this account as an organization.`,
    publicBody: l`${brandName} has verified this account as a public body.`,
    officeHolder: l`${brandName} has verified this account as a person in public office.`,
  }

  /** What a verifier may verify, most common first. */
  function listRights(rights: VerifierRights): string[] {
    return [
      l`People`,
      ...(rights.organization ? [l`Organizations`] : []),
      ...(rights.publicBody ? [l`Public bodies and offices`] : []),
    ]
  }

  return {names, sentences, listRights}
}
