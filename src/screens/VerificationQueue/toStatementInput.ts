import {type ResolvedStatement} from '#/lib/verification/statement'
import {type StatementInput} from '#/state/queries/verification/writes'

/**
 * What to write to confirm a statement as it is. A date to check it again that
 * has come is done with, one still ahead stays.
 */
export function toStatementInput({
  kind,
  title,
  validUntil,
  reviewOn,
}: ResolvedStatement): StatementInput {
  return {
    kind,
    ...(title ? {title} : {}),
    ...(validUntil ? {validUntil} : {}),
    ...(reviewOn && new Date(reviewOn).getTime() > Date.now()
      ? {reviewOn}
      : {}),
  }
}
