import {type VerificationCategory} from '#/lib/verification/sources'
import brand from '#/config/brand.json'

/**
 * Fixed, unlike most colors: with the accent color a user picked, a person's
 * check could look like an organization's. Each one works on light and dark
 * backgrounds, and with a white check on it. Our own account alone has the brand
 * color.
 */
export const VERIFICATION_COLORS: Record<VerificationCategory, string> = {
  person: '#2E7CF6',
  organization: '#B57800',
  public: '#64758B',
  official: brand.colors.accents.woodruff.primary_500,
}
