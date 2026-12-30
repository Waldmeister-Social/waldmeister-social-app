import {type VerificationCategory} from '#/lib/verification/sources'

/**
 * Fixed, unlike most colors: with the accent color a user picked, a person's
 * check could look like an organization's. Each one works on light and dark
 * backgrounds, and with a white check on it.
 */
export const VERIFICATION_COLORS: Record<VerificationCategory, string> = {
  person: '#2E7CF6',
  organization: '#B57800',
  public: '#64758B',
}
