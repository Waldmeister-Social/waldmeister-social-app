/**
 * What a verification record vouches for: the names the subject had when it was
 * issued.
 */
export type VerifiedNames = {handle: string; displayName: string}

/**
 * The letters and digits of a name, without case, spacing, punctuation, emoji
 * or invisible characters. NFKC also folds styled letters into plain ones.
 */
export function simplify(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '')
}

/** Whether two display names differ in decoration at most. */
export function isSameDisplayName(a: string, b: string): boolean {
  const simpleA = simplify(a)
  const simpleB = simplify(b)
  // Two names made of emoji only both simplify to nothing, yet may differ.
  if (!simpleA && !simpleB) return a.trim() === b.trim()
  return simpleA === simpleB
}

/**
 * Whether a verification still applies to the account as it is named now.
 * Decorating the display name is fine; any other change needs a new look by a
 * verifier, or a verified account could pass for someone else.
 */
export function matchesVerifiedNames(
  verified: VerifiedNames,
  profile: {handle: string; displayName?: string},
): boolean {
  return (
    verified.handle.toLowerCase() === profile.handle.toLowerCase() &&
    isSameDisplayName(verified.displayName, profile.displayName ?? '')
  )
}
