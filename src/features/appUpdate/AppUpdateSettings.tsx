import {useState} from 'react'
import {useLingui} from '@lingui/react/macro'
import {useMutation} from '@tanstack/react-query'

import * as SettingsList from '#/screens/Settings/components/SettingsList'
import {ArrowRotateClockwise_Stroke2_Corner0_Rounded as UpdateIcon} from '#/components/icons/ArrowRotate'
import {Download_Stroke2_Corner0_Rounded as ChannelIcon} from '#/components/icons/Download'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {device, useStorage} from '#/storage'
import {checkForAppUpdate, HAS_APP_UPDATES} from './api'
import {AppUpdatePrompt} from './AppUpdatePrompt'
import {ChannelPrompt, useChannelNames} from './ChannelPrompt'
import {type AppUpdate} from './info'

/** The entries for updates in the About settings. */
export function AppUpdateSettings() {
  return HAS_APP_UPDATES ? <AppUpdateSettingsInner /> : null
}

function AppUpdateSettingsInner() {
  const {t: l} = useLingui()
  const names = useChannelNames()
  const updateControl = Prompt.usePromptControl()
  const channelControl = Prompt.usePromptControl()
  const [channel = 'latest'] = useStorage(device, ['appUpdateChannel'])
  const [update, setUpdate] = useState<AppUpdate>()

  const {mutate: check, isPending} = useMutation({
    mutationFn: () =>
      checkForAppUpdate(
        device.get(['appUpdateChannel']) ?? 'latest',
        device.get(['appUpdateLogin']),
      ),
    onSuccess: ({update: found, problem}) => {
      if (found) {
        setUpdate(found)
        updateControl.open()
      } else if (problem === 'login') {
        Toast.show(l`The name or password for alpha versions is wrong`, {
          type: 'error',
        })
      } else if (problem) {
        Toast.show(l`Couldn’t check for updates`, {type: 'error'})
      } else {
        Toast.show(l`You have the newest version`)
      }
    },
  })

  return (
    <>
      <SettingsList.PressableItem
        testID="appUpdateCheck"
        label={l`Check for updates`}
        disabled={isPending}
        onPress={() => check()}>
        <SettingsList.ItemIcon icon={UpdateIcon} />
        <SettingsList.ItemText>{l`Check for updates`}</SettingsList.ItemText>
        {isPending && <SettingsList.ItemIcon icon={Loader} />}
      </SettingsList.PressableItem>
      <SettingsList.PressableItem
        testID="appUpdateChannel"
        label={l`Update channel: ${names[channel]}`}
        onPress={() => channelControl.open()}>
        <SettingsList.ItemIcon icon={ChannelIcon} />
        <SettingsList.ItemText>{l`Update channel`}</SettingsList.ItemText>
        <SettingsList.BadgeText>{names[channel]}</SettingsList.BadgeText>
      </SettingsList.PressableItem>
      <AppUpdatePrompt control={updateControl} update={update} />
      <ChannelPrompt control={channelControl} onSaved={() => check()} />
    </>
  )
}
