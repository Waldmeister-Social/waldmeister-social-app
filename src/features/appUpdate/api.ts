import {applicationId, nativeBuildVersion} from 'expo-application'
import {Directory, File, Paths} from 'expo-file-system'
import * as IntentLauncher from 'expo-intent-launcher'

import {logger} from '#/logger'
import brand from '#/config/brand.json'
import {IS_ANDROID, IS_DEV} from '#/env'
import {
  type AppUpdate,
  type AppUpdateChannel,
  type AppUpdateLogin,
  basicAuth,
  channelsFor,
  parseAppUpdateInfo,
  pickAppUpdate,
  versionCodeOfFile,
} from './info'

/** Only arm64 is built, see docs/android.md. */
const BASE_URL = `${brand.appUpdates}/android/arm64`

const TIMEOUT = 15_000
const FLAG_GRANT_READ_URI_PERMISSION = 1

/**
 * Builds of pull requests have another ID and key, so the release would be
 * installed next to them.
 */
export const HAS_APP_UPDATES =
  IS_ANDROID && !IS_DEV && applicationId === brand.androidPackage

const installedVersion = Number(nativeBuildVersion)

/** `login`: the alpha channel refused the name or password. */
export type AppUpdateProblem = 'login' | 'network'

/** The password goes to the alpha channel and nowhere else. */
function headersFor(
  channel: AppUpdateChannel,
  login: AppUpdateLogin | undefined,
): Record<string, string> {
  return channel === 'alpha' && login ? {Authorization: basicAuth(login)} : {}
}

async function fetchOffer(
  channel: AppUpdateChannel,
  login: AppUpdateLogin | undefined,
): Promise<AppUpdate | AppUpdateProblem | undefined> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const res = await fetch(`${BASE_URL}/${channel}/info.json`, {
      headers: headersFor(channel, login),
      signal: controller.signal,
    })
    if (res.status === 401) return 'login'
    /* Nothing was published there yet */
    if (res.status === 404) return undefined
    if (!res.ok) return 'network'
    const info = parseAppUpdateInfo(await res.json())
    if (!info) {
      logger.error('appUpdate: info.json is not valid', {channel})
      return 'network'
    }
    return {...info, channel}
  } catch {
    return 'network'
  } finally {
    clearTimeout(timeout)
  }
}

/** Whether the server lets someone into the alpha channel at the moment. */
export async function checkAlphaAccess(
  login: AppUpdateLogin | undefined,
): Promise<'active' | AppUpdateProblem> {
  const result = await fetchOffer('alpha', login)
  return typeof result === 'string' ? result : 'active'
}

/**
 * Looks for a newer version. A channel that does not answer does not hide what
 * the others have.
 */
export async function checkForAppUpdate(
  channel: AppUpdateChannel,
  login: AppUpdateLogin | undefined,
): Promise<{update?: AppUpdate; problem?: AppUpdateProblem}> {
  const results = await Promise.all(
    channelsFor(channel).map(name => fetchOffer(name, login)),
  )
  const problems = results.filter(result => typeof result === 'string')
  return {
    update: pickAppUpdate(
      results.filter(result => typeof result === 'object'),
      installedVersion,
    ),
    problem: problems.includes('login') ? 'login' : problems[0],
  }
}

const getDirectory = () => new Directory(Paths.cache, 'app-update')

const getDownloads = () => {
  const directory = getDirectory()
  return directory.exists
    ? directory.list().filter(entry => entry instanceof File)
    : []
}

/**
 * Removes downloads that have been installed. Returns whether one is left:
 * Android may end the app when it is first allowed to install others, and then
 * the installation is still to come.
 */
export function cleanUpAppUpdates(): boolean {
  let isPending = false
  try {
    for (const file of getDownloads()) {
      if ((versionCodeOfFile(file.name) ?? 0) > installedVersion) {
        isPending = true
      } else {
        file.delete()
      }
    }
  } catch (e) {
    logger.error('appUpdate: failed to clean up', {safeMessage: e})
  }
  return isPending
}

/** Keeps what is already there, so that a second attempt starts at once. */
export async function downloadAppUpdate(
  update: AppUpdate,
  login: AppUpdateLogin | undefined,
  {
    signal,
    onProgress,
  }: {signal: AbortSignal; onProgress: (fraction: number) => void},
): Promise<File> {
  const directory = getDirectory()
  directory.create({intermediates: true, idempotent: true})
  const target = new File(directory, update.file)
  if (target.exists && target.size === update.size) return target

  for (const file of getDownloads()) file.delete()
  const task = File.createDownloadTask(
    `${BASE_URL}/${update.channel}/${update.file}`,
    target,
    {
      headers: headersFor(update.channel, login),
      signal,
      onProgress: ({bytesWritten}) =>
        onProgress(Math.min(bytesWritten / update.size, 1)),
    },
  )
  await task.downloadAsync()
  if (target.size !== update.size) throw new Error('The download is incomplete')
  return target
}

/**
 * Hands the file to Android, which asks for confirmation, and for permission
 * the first time. It only accepts a file signed with the key of the installed
 * app, so a file from elsewhere cannot get in this way.
 */
export async function installAppUpdate(file: File) {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  })
}
