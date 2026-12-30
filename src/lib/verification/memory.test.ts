import {type ListVerification} from './sources'

const mockGet = jest.fn()
const mockSet = jest.fn()
jest.mock('#/storage', () => ({
  device: {
    get: (...args: unknown[]) => mockGet(...args) as unknown,
    set: (...args: unknown[]) => mockSet(...args) as unknown,
  },
}))

const nothing: ListVerification = {verifications: [], isVerifier: false}
const verifier: ListVerification = {verifications: [], isVerifier: true}

type Memory = typeof import('./memory')

/** As after a restart, with only storage left. */
function start(): Memory {
  let memory: Memory
  jest.isolateModules(() => {
    memory = require('./memory') as Memory
  })
  return memory!
}

beforeEach(() => {
  jest.useFakeTimers()
  mockGet.mockReset()
  mockSet.mockReset()
})
afterEach(() => jest.useRealTimers())

it('recalls what it was told, also after a restart', () => {
  const memory = start()
  memory.rememberVerification('did:plc:a', verifier)
  memory.rememberVerification('did:plc:b', verifier)
  expect(memory.recallVerification('did:plc:a')).toBe(verifier)
  jest.runAllTimers()
  expect(mockSet).toHaveBeenCalledTimes(1)
  const [key, stored] = mockSet.mock.calls[0] as [string[], unknown]
  expect(key).toEqual(['verificationsSeen'])
  mockGet.mockReturnValue(stored)
  expect(start().recallVerification('did:plc:b')).toEqual(verifier)
})

it('forgets those who lost it, and never notes those without', () => {
  mockGet.mockReturnValue({'did:plc:a': verifier})
  const memory = start()
  memory.rememberVerification('did:plc:b', nothing)
  jest.runAllTimers()
  expect(mockSet).not.toHaveBeenCalled()
  memory.rememberVerification('did:plc:a', nothing)
  jest.runAllTimers()
  expect(mockSet).toHaveBeenCalledWith(['verificationsSeen'], {})
})

it('keeps the latest only', () => {
  const memory = start()
  for (let i = 0; i < 500; i++) {
    memory.rememberVerification(`did:plc:${i}`, verifier)
  }
  jest.runAllTimers()
  expect(memory.recallVerification('did:plc:0')).toBeUndefined()
  expect(memory.recallVerification('did:plc:499')).toEqual(verifier)
})

it('does without storage that cannot be used', () => {
  mockGet.mockImplementation(() => {
    throw new Error('unavailable')
  })
  mockSet.mockImplementation(() => {
    throw new Error('full')
  })
  const memory = start()
  memory.rememberVerification('did:plc:a', verifier)
  expect(() => jest.runAllTimers()).not.toThrow()
  expect(memory.recallVerification('did:plc:a')).toEqual(verifier)
})
