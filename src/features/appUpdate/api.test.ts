import {checkAlphaAccess, checkForAppUpdate} from './api'

jest.mock('expo-application', () => ({
  applicationId: 'eu.waldmeister.app',
  nativeBuildVersion: '7',
}))
jest.mock('expo-file-system', () => ({}))
jest.mock('expo-intent-launcher', () => ({}))

const login = {name: 'elias', password: 'secret'}
const info = (versionCode: number) => ({
  versionCode,
  version: '1.140.0',
  file: `waldmeister-1.140.0-${versionCode}.apk`,
  size: 84_000_000,
})

/** Answers by channel: a status, or the content of info.json. */
function serve(answers: Record<string, number | object>) {
  const fetchMock = jest.fn((url: string, _init: RequestInit) => {
    const answer = answers[url.split('/').at(-2)!]
    if (answer === undefined) {
      return Promise.reject(new TypeError('Network request failed'))
    }
    return Promise.resolve(
      typeof answer === 'number'
        ? new Response('', {status: answer})
        : new Response(JSON.stringify(answer)),
    )
  })
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

describe('checkForAppUpdate', () => {
  it('asks the address of the channel', async () => {
    const fetchMock = serve({latest: info(8)})
    const {update, problem} = await checkForAppUpdate('latest', undefined)
    expect(update).toMatchObject({versionCode: 8, channel: 'latest'})
    expect(problem).toBeUndefined()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://updates.waldmeister.eu/android/arm64/latest/info.json',
    ])
  })

  it('sends the password to the alpha channel alone', async () => {
    const fetchMock = serve({latest: info(7), beta: info(8), alpha: info(9)})
    const {update} = await checkForAppUpdate('alpha', login)
    expect(update).toMatchObject({versionCode: 9, channel: 'alpha'})
    for (const [url, init] of fetchMock.mock.calls) {
      const hasPassword = 'Authorization' in (init.headers as object)
      expect(hasPassword).toBe(url.includes('/alpha/'))
    }
  })

  it('offers what the other channels have when the password is wrong', async () => {
    serve({latest: info(8), beta: 404, alpha: 401})
    const result = await checkForAppUpdate('alpha', login)
    expect(result.update?.channel).toBe('latest')
    expect(result.problem).toBe('login')
  })

  it('treats a channel without versions as up to date', async () => {
    serve({latest: 404})
    expect(await checkForAppUpdate('latest', undefined)).toEqual({})
  })

  it.each([
    ['no connection', {}],
    ['a server error', {latest: 502}],
    ['another kind of answer', {latest: {hello: 'world'}}],
  ])('reports %s', async (_, answers) => {
    serve(answers)
    expect(await checkForAppUpdate('latest', undefined)).toEqual({
      problem: 'network',
    })
  })
})

describe('checkAlphaAccess', () => {
  it.each([
    ['a version', info(9), 'active'],
    ['no version yet', 404, 'active'],
    ['a wrong password', 401, 'login'],
    ['a server error', 502, 'network'],
  ])('understands %s', async (_, answer, expected) => {
    serve({alpha: answer})
    expect(await checkAlphaAccess(login)).toBe(expected)
  })
})
