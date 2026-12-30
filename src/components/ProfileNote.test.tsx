import type * as RN from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render, screen} from '@testing-library/react-native'

import type * as bsky from '#/types/bsky'
import {VerifiedTitle} from './ProfileNote'

jest.mock('#/alf', () => ({
  atoms: {},
  useTheme: () => ({
    atoms: {text_contrast_medium: {color: 'gray'}},
    palette: {primary_500: 'green'},
  }),
}))
jest.mock('#/components/icons/brands/VerifierCheck', () => ({
  VerifierCheckOutline: () => null,
}))
jest.mock('#/components/icons/BrandLogo', () => ({BrandLogo: () => null}))
jest.mock('#/components/icons/Flag', () => ({
  Flag_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/Typography', () => {
  const {Text} = require('react-native') as typeof RN
  return {Text}
})
jest.mock('#/config/brand', () => ({BRAND: {name: 'Waldmeister'}}))
jest.mock('#/components/verification', () => ({
  useSimpleVerificationState: () => mockState,
}))
jest.mock('#/state/queries/preferences', () => ({
  usePreferencesQuery: () => ({
    data: {verificationPrefs: {hideBadges: mockHidden}},
  }),
}))
jest.mock('#/state/queries/verification/useIsTeamMember', () => ({
  useIsTeamMember: () => mockIsMember,
}))

let mockState: {
  title?: string
  showBadge?: boolean
  badge?: {category: string}
}
let mockIsMember = false
let mockHidden = false
const profile = {
  did: 'did:plc:a',
  handle: 'a.test',
} as bsky.profile.AnyProfileView

function note(props: {showTeam?: boolean; showSource?: boolean} = {}) {
  render(
    <I18nProvider i18n={i18n}>
      <VerifiedTitle profile={profile} {...props} />
    </I18nProvider>,
  )
  const text = screen.queryByText(/./)
  return text ? (text.props as {children: string}).children : null
}

beforeAll(() => i18n.loadAndActivate({locale: 'en', messages: {}}))

beforeEach(() => {
  mockState = {}
  mockIsMember = false
  mockHidden = false
})

it('names the team, with the confirmed role if there is one', () => {
  mockIsMember = true
  expect(note({showTeam: true})).toBe('Team Waldmeister')
  screen.unmount()
  mockState = {title: 'Chef'}
  expect(note({showTeam: true, showSource: true})).toBe(
    'Team Waldmeister · Chef',
  )
})

it('leaves the team out where it was not asked for, as in posts', () => {
  mockIsMember = true
  expect(note()).toBeNull()
  screen.unmount()
  mockState = {title: 'Chef'}
  expect(note()).toBe('Chef')
})

it('shows no team to those who hide marks, or for our own account', () => {
  mockIsMember = true
  mockHidden = true
  expect(note({showTeam: true})).toBeNull()
  screen.unmount()
  mockHidden = false
  mockState = {showBadge: true, badge: {category: 'official'}}
  expect(note({showTeam: true})).toBe('Official account of Waldmeister')
})
