import {isSameDisplayName, matchesVerifiedNames} from './names'

describe('isSameDisplayName', () => {
  it.each([
    ['Lena Beispiel', 'Lena Beispiel'],
    ['Lena Beispiel', 'lena  beispiel'],
    ['Lena Beispiel', 'Lena Beispiel 🌲✨'],
    ['Lena Beispiel', '👩🏽‍💻 Lena Beispiel'],
    ['Beispielverein e. V.', 'Beispielverein e.V.'],
    ['Lena Beispiel', 'Lena\u200b Beispiel'],
    ['Lena', '𝐋𝐞𝐧𝐚'],
    ['Müller', 'Mu\u0308ller'],
    ['', ''],
  ])('takes %j and %j for the same name', (a, b) => {
    expect(isSameDisplayName(a, b)).toBe(true)
    expect(isSameDisplayName(b, a)).toBe(true)
  })

  it.each([
    ['Lena Beispiel', 'Bundesregierung'],
    ['Lena Beispiel', 'Lena Beispiel (Bundesregierung)'],
    ['Lena Beispiel', ''],
    ['Lena Beispiel', '🌲'],
    ['Müller', 'Muller'],
    // A Cyrillic letter that looks like the Latin one
    ['Lena', 'Len\u0430'],
    ['🌲', '🔥'],
  ])('tells %j and %j apart', (a, b) => {
    expect(isSameDisplayName(a, b)).toBe(false)
    expect(isSameDisplayName(b, a)).toBe(false)
  })
})

describe('matchesVerifiedNames', () => {
  const verified = {handle: 'lena.example.com', displayName: 'Lena'}

  it('ignores the case of the handle', () => {
    expect(
      matchesVerifiedNames(verified, {
        handle: 'Lena.example.com',
        displayName: 'Lena 🌲',
      }),
    ).toBe(true)
  })

  it('does not hold for another handle or a removed name', () => {
    expect(
      matchesVerifiedNames(verified, {
        handle: 'lena.example.org',
        displayName: 'Lena',
      }),
    ).toBe(false)
    expect(matchesVerifiedNames(verified, {handle: verified.handle})).toBe(
      false,
    )
  })
})
