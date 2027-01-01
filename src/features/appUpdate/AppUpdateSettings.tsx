import {useState} from 'react'
import {useLingui} from '@lingui/react/macro'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {useHaptics} from '#/lib/haptics'
import {createQueryKey} from '#/state/queries/util'
import * as SettingsList from '#/screens/Settings/components/SettingsList'
import {useTheme} from '#/alf'
import {ArrowRotateClockwise_Stroke2_Corner0_Rounded as UpdateIcon} from '#/components/icons/ArrowRotate'
import {Download_Stroke2_Corner0_Rounded as ChannelIcon} from '#/components/icons/Download'
import {Lock_Stroke2_Corner0_Rounded as AccessIcon} from '#/components/icons/Lock'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {device, useStorage} from '#/storage'
import {checkAlphaAccess, checkForAppUpdate, HAS_APP_UPDATES} from './api'
import {AppUpdatePrompt} from './AppUpdatePrompt'
import {ChannelPrompt, useChannelNames} from './ChannelPrompt'
import {type AppUpdate} from './info'

const alphaAccessKeyRoot = 'alphaAccess'

/** The entries for updates in the About settings. */
export function AppUpdateSettings() {
  return HAS_APP_UPDATES ? <AppUpdateSettingsInner /> : null
}

function AppUpdateSettingsInner() {
  const {t: l} = useLingui()
  const haptics = useHaptics()
  const queryClient = useQueryClient()
  const names = useChannelNames()
  const updateControl = Prompt.usePromptControl()
  const channelControl = Prompt.usePromptControl()
  const [channel = 'latest'] = useStorage(device, ['appUpdateChannel'])
  const [update, setUpdate] = useState<AppUpdate>()
  const [showAlpha, setShowAlpha] = useState(false)

  const chooseChannel = (withAlpha: boolean) => {
    setShowAlpha(withAlpha)
    channelControl.open()
  }

  const {mutate: check, isPending} = useMutation({
    mutationFn: () =>
      checkForAppUpdate(
        device.get(['appUpdateChannel']) ?? 'latest',
        device.get(['appUpdateLogin']),
      ),
    onSuccess: ({update: found, problem}) => {
      void queryClient.invalidateQueries({queryKey: [alphaAccessKeyRoot]})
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
        onPress={() => chooseChannel(false)}
        /* Alpha is for invited people, and of no use to others */
        onLongPress={() => {
          haptics.longPress()
          chooseChannel(true)
        }}>
        <SettingsList.ItemIcon icon={ChannelIcon} />
        <SettingsList.ItemText>{l`Update channel`}</SettingsList.ItemText>
        <SettingsList.BadgeText>{names[channel]}</SettingsList.BadgeText>
      </SettingsList.PressableItem>
      {channel === 'alpha' && (
        <AlphaAccess onPress={() => chooseChannel(true)} />
      )}
      <AppUpdatePrompt control={updateControl} update={update} />
      <ChannelPrompt
        control={channelControl}
        showAlpha={showAlpha}
        onSaved={() => check()}
      />
    </>
  )
}

/** Whether the alpha login works, asked anew each time the screen opens. */
function AlphaAccess({onPress}: {onPress: () => void}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [login] = useStorage(device, ['appUpdateLogin'])
  const {data: access} = useQuery({
    queryKey: createQueryKey(alphaAccessKeyRoot, {name: login?.name}),
    queryFn: () => checkAlphaAccess(login),
    staleTime: 0,
    gcTime: 0,
  })

  const status = {
    active: {text: l`Active`, color: t.palette.positive_600},
    login: {text: l`Name or password wrong`, color: t.palette.negative_500},
    network: {text: l`Can’t be checked right now`, color: undefined},
  }
  const {text, color} = access
    ? status[access]
    : {text: l`Checking…`, color: undefined}

  return (
    <SettingsList.PressableItem
      testID="appUpdateAlphaAccess"
      label={l`Alpha access: ${text}`}
      onPress={onPress}>
      <SettingsList.ItemIcon icon={AccessIcon} />
      <SettingsList.ItemText>{l`Alpha access`}</SettingsList.ItemText>
      <SettingsList.BadgeText style={color && {color}}>
        {text}
      </SettingsList.BadgeText>
    </SettingsList.PressableItem>
  )
}
