import {type ListVerification} from '#/lib/verification/sources'
import {device} from '#/storage'

/**
 * What verified accounts were last known as, on this device. Shown until the
 * current answer is in, so that marks do not pop up, and shift what is beside
 * them, each time an account comes into view.
 *
 * For showing only. It decides nothing, and is replaced as soon as the answer is
 * there.
 */
type Memory = Record<string, ListVerification>

const MAX_REMEMBERED = 400
/** Many accounts come into view at once, and are written in one go. */
const WRITE_DELAY = 1e3

let memory: Memory | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function load(): Memory {
  if (!memory) {
    try {
      const stored = device.get(['verificationsSeen'])
      memory = stored && typeof stored === 'object' ? stored : {}
    } catch {
      memory = {}
    }
  }
  return memory
}

function save() {
  timer = undefined
  const entries = Object.entries(load()).slice(-MAX_REMEMBERED)
  memory = Object.fromEntries(entries)
  try {
    device.set(['verificationsSeen'], memory)
  } catch {
    // Storage that cannot be written only costs the head start.
  }
}

/** What the account was last known as, or undefined if nothing is known. */
export function recallVerification(did: string): ListVerification | undefined {
  return load()[did]
}

/** Remembers the answer; the accounts seen longest ago make room for it. */
export function rememberVerification(did: string, answer: ListVerification) {
  const known = load()
  const isEmpty =
    !answer.isVerifier &&
    !answer.bluesky?.isVerifier &&
    answer.verifications.length === 0 &&
    !answer.bluesky?.verifications.length
  if (isEmpty && !(did in known)) return
  // Moves it to the end, where the latest are
  delete known[did]
  if (!isEmpty) known[did] = answer
  timer ??= setTimeout(save, WRITE_DELAY)
}
