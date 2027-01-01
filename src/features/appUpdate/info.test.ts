import {
  type AppUpdate,
  basicAuth,
  channelsFor,
  isCheckDue,
  parseAppUpdateInfo,
  pickAppUpdate,
  versionCodeOfFile,
} from './info'

const info = {
  versionCode: 7,
  version: '1.140.0',
  file: 'waldmeister-1.140.0-7.apk',
  size: 84_000_000,
}
const offer = (channel: AppUpdate['channel'], versionCode: number) =>
  ({...info, notes: '', urgent: false, channel, versionCode}) as AppUpdate

describe('parseAppUpdateInfo', () => {
  it('reads what the release workflow writes', () => {
    expect(parseAppUpdateInfo({...info, date: '2027-01-01'})).toEqual({
      ...info,
      notes: '',
      urgent: false,
    })
  })

  it.each([
    ['a path', {file: '../beta/a.apk'}],
    ['another server', {file: 'https://example.com/a.apk'}],
    ['another kind of file', {file: 'a.html'}],
    ['a version code as text', {versionCode: '7'}],
    ['no size', {size: undefined}],
  ])('rejects %s', (_, change) => {
    expect(parseAppUpdateInfo({...info, ...change})).toBeUndefined()
  })

  it('rejects something else', () => {
    expect(parseAppUpdateInfo(null)).toBeUndefined()
    expect(parseAppUpdateInfo('<html>')).toBeUndefined()
  })
})

describe('channelsFor', () => {
  it('includes the more stable channels', () => {
    expect(channelsFor('latest')).toEqual(['latest'])
    expect(channelsFor('beta')).toEqual(['latest', 'beta'])
    expect(channelsFor('alpha')).toEqual(['latest', 'beta', 'alpha'])
  })
})

describe('pickAppUpdate', () => {
  it('takes the newest, whatever its channel', () => {
    const offers = [offer('latest', 9), offer('beta', 8)]
    expect(pickAppUpdate(offers, 7)?.channel).toBe('latest')
    expect(pickAppUpdate(offers.reverse(), 7)?.channel).toBe('latest')
  })

  it('takes a promoted version from the more stable channel', () => {
    const offers = [offer('latest', 8), offer('beta', 8)]
    expect(pickAppUpdate(offers, 7)?.channel).toBe('latest')
  })

  it('never offers the installed version or an older one', () => {
    expect(pickAppUpdate([offer('latest', 7)], 7)).toBeUndefined()
    expect(pickAppUpdate([offer('latest', 6)], 7)).toBeUndefined()
    expect(pickAppUpdate([], 7)).toBeUndefined()
  })
})

describe('isCheckDue', () => {
  const day = 24 * 60 * 60 * 1000
  const now = 1_800_000_000_000

  it('is once a day', () => {
    expect(isCheckDue(undefined, now)).toBe(true)
    expect(isCheckDue(now - day + 1, now)).toBe(false)
    expect(isCheckDue(now - day, now)).toBe(true)
  })

  it('survives a clock that was set back', () => {
    expect(isCheckDue(now + day, now)).toBe(true)
  })
})

describe('basicAuth', () => {
  it('encodes as UTF-8', () => {
    expect(basicAuth({name: 'elias', password: 'grün:ß'})).toBe(
      `Basic ${Buffer.from('elias:grün:ß', 'utf8').toString('base64')}`,
    )
  })
})

describe('versionCodeOfFile', () => {
  it('reads the end of the name', () => {
    expect(versionCodeOfFile('waldmeister-1.140.0-12.apk')).toBe(12)
    expect(versionCodeOfFile('something.apk')).toBeUndefined()
  })
})
