import {z} from 'zod'

/** Most stable first. The names are also directories on the update server. */
export const APP_UPDATE_CHANNELS = ['latest', 'beta', 'alpha'] as const

export type AppUpdateChannel = (typeof APP_UPDATE_CHANNELS)[number]

/** Name and password for the alpha channel, which not everyone may use. */
export type AppUpdateLogin = {name: string; password: string}

const infoSchema = z.object({
  versionCode: z.number().int().positive(),
  version: z.string().min(1),
  /** In the directory of info.json. Anything else could lead elsewhere. */
  file: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*\.apk$/),
  /** In bytes. */
  size: z.number().int().positive(),
  notes: z.string().default(''),
  /** Asks again although the version was put off. */
  urgent: z.boolean().default(false),
})

/** The info.json of a channel, written by scripts/android-update-info.sh. */
export type AppUpdateInfo = z.infer<typeof infoSchema>

export type AppUpdate = AppUpdateInfo & {channel: AppUpdateChannel}

export function parseAppUpdateInfo(json: unknown): AppUpdateInfo | undefined {
  return infoSchema.safeParse(json).data
}

/**
 * The channels someone gets versions from: their own and all more stable ones,
 * so that nobody on beta waits for a beta newer than the release.
 */
export function channelsFor(channel: AppUpdateChannel): AppUpdateChannel[] {
  return APP_UPDATE_CHANNELS.slice(0, APP_UPDATE_CHANNELS.indexOf(channel) + 1)
}

/**
 * The newest version above the installed one. Android refuses older ones, so
 * after a change to a more stable channel nothing comes until it has caught up.
 */
export function pickAppUpdate(
  offers: AppUpdate[],
  installed: number,
): AppUpdate | undefined {
  let best: AppUpdate | undefined
  for (const offer of offers) {
    if (offer.versionCode <= (best?.versionCode ?? installed)) continue
    best = offer
  }
  return best
}

const CHECK_INTERVAL = 24 * 60 * 60 * 1000

/** A time in the future means the clock was changed, and must not block. */
export function isCheckDue(checkedAt: number | undefined, now: number) {
  return (
    checkedAt === undefined ||
    checkedAt > now ||
    now - checkedAt >= CHECK_INTERVAL
  )
}

/** The header for HTTP basic auth, in UTF-8 as on the server. */
export function basicAuth({name, password}: AppUpdateLogin): string {
  const bytes = new TextEncoder().encode(`${name}:${password}`)
  return `Basic ${btoa(String.fromCharCode(...bytes))}`
}

/** The version code in the name of a downloaded file, see the release workflow. */
export function versionCodeOfFile(name: string): number | undefined {
  const match = /-(\d+)\.apk$/.exec(name)
  return match ? Number(match[1]) : undefined
}
