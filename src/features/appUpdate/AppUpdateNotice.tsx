import {useEffect, useEffectEvent, useState} from 'react'
import {AppState} from 'react-native'

import {useComposerState} from '#/state/shell/composer'
import * as Prompt from '#/components/Prompt'
import {device} from '#/storage'
import {checkForAppUpdate, cleanUpAppUpdates, HAS_APP_UPDATES} from './api'
import {AppUpdatePrompt} from './AppUpdatePrompt'
import {type AppUpdate, isCheckDue} from './info'

/** Looks for a new version once a day and offers it. */
export function AppUpdateNotice() {
  const control = Prompt.usePromptControl()
  const composer = useComposerState()
  const [update, setUpdate] = useState<AppUpdate>()

  const offer = useEffectEvent((found: AppUpdate) => {
    /* Never in the middle of writing. The next check comes tomorrow. */
    if (composer) return
    setUpdate(found)
    control.open()
  })

  useEffect(() => {
    if (!HAS_APP_UPDATES) return
    const check = async (isPending = false) => {
      const now = Date.now()
      if (!isPending && !isCheckDue(device.get(['appUpdateCheckedAt']), now)) {
        return
      }
      const {update: found, problem} = await checkForAppUpdate(
        device.get(['appUpdateChannel']) ?? 'latest',
        device.get(['appUpdateLogin']),
      )
      /* Without a connection, the next start tries again */
      if (problem !== 'network') device.set(['appUpdateCheckedAt'], now)
      if (!found) return
      const isDismissed =
        device.get(['appUpdateDismissed']) === found.versionCode
      if (!isDismissed || found.urgent) offer(found)
    }
    void check(cleanUpAppUpdates())
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void check()
    })
    return () => subscription.remove()
  }, [])

  return <AppUpdatePrompt control={control} update={update} />
}
