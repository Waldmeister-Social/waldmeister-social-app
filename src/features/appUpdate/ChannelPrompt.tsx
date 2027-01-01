import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {PasswordField} from '#/components/forms/PasswordField'
import * as TextField from '#/components/forms/TextField'
import * as Toggle from '#/components/forms/Toggle'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {device, useStorage} from '#/storage'
import {APP_UPDATE_CHANNELS, type AppUpdateChannel} from './info'

export function useChannelNames(): Record<AppUpdateChannel, string> {
  const {t: l} = useLingui()
  return {
    latest: l({message: 'Stable', comment: 'Name of an app update channel'}),
    beta: l({message: 'Beta', comment: 'Name of an app update channel'}),
    alpha: l({message: 'Alpha', comment: 'Name of an app update channel'}),
  }
}

export function ChannelPrompt({
  control,
  showAlpha,
  onSaved,
}: {
  control: Prompt.PromptControlProps
  /** Whether to offer alpha to someone who is not on it. */
  showAlpha: boolean
  onSaved: () => void
}) {
  return (
    <Prompt.Outer control={control} testID="appUpdateChannelPrompt">
      <ChannelPromptInner
        control={control}
        showAlpha={showAlpha}
        onSaved={onSaved}
      />
    </Prompt.Outer>
  )
}

function ChannelPromptInner({
  control,
  showAlpha,
  onSaved,
}: {
  control: Prompt.PromptControlProps
  showAlpha: boolean
  onSaved: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const names = useChannelNames()
  const [channel = 'latest', setChannel] = useStorage(device, [
    'appUpdateChannel',
  ])
  const [login, setLogin] = useStorage(device, ['appUpdateLogin'])
  const [selected, setSelected] = useState(channel)
  const [name, setName] = useState(login?.name ?? '')
  const [password, setPassword] = useState(login?.password ?? '')

  const options = APP_UPDATE_CHANNELS.filter(
    id => id !== 'alpha' || showAlpha || channel === 'alpha',
  )
  const descriptions = {
    latest: l`Versions that have been tried out`,
    beta: l`New versions first, sometimes with mistakes`,
    alpha: l`Unfinished versions, for invited people only`,
  }
  const canSave =
    selected !== 'alpha' || (name.trim().length > 0 && password.length > 0)

  const save = () => {
    /* Keyboard submit does not inherit the button's disabled state. */
    if (!canSave) return
    control.close(() => {
      setChannel(selected)
      setLogin(selected === 'alpha' ? {name: name.trim(), password} : undefined)
      onSaved()
    })
  }

  return (
    <>
      <Prompt.Content>
        <Prompt.TitleText>
          <Trans>Update channel</Trans>
        </Prompt.TitleText>
        <Prompt.DescriptionText>
          <Trans>
            After a change to a more stable channel, the next update comes once
            that channel is newer than your version.
          </Trans>
        </Prompt.DescriptionText>
        <Toggle.Group
          type="radio"
          label={l`Update channel`}
          values={[selected]}
          onChange={values => setSelected(values[0] as AppUpdateChannel)}>
          <View style={[a.gap_lg, a.pb_lg]}>
            {options.map(id => (
              <Toggle.Item
                key={id}
                name={id}
                label={names[id]}
                style={[a.flex_row, a.align_start, a.gap_sm]}>
                <Toggle.Radio />
                <View style={[a.flex_1, a.gap_2xs]}>
                  <Toggle.LabelText
                    style={[a.text_md, a.font_normal, t.atoms.text]}>
                    {names[id]}
                  </Toggle.LabelText>
                  <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                    {descriptions[id]}
                  </Text>
                </View>
              </Toggle.Item>
            ))}
          </View>
        </Toggle.Group>
        {selected === 'alpha' && (
          <View style={[a.gap_md, a.pb_lg]}>
            <View>
              <TextField.LabelText>
                <Trans>Name for alpha versions</Trans>
              </TextField.LabelText>
              <TextField.Root>
                <TextField.Input
                  label={l`Name for alpha versions`}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                />
              </TextField.Root>
            </View>
            <View>
              <TextField.LabelText>
                <Trans>Password for alpha versions</Trans>
              </TextField.LabelText>
              <PasswordField
                label={l`Password for alpha versions`}
                value={password}
                onChangeText={setPassword}
                autoComplete="off"
                onSubmitEditing={save}
              />
            </View>
          </View>
        )}
      </Prompt.Content>
      <Prompt.Actions>
        <Button
          label={l`Save`}
          size="large"
          color="primary"
          disabled={!canSave}
          onPress={save}>
          <ButtonText>
            <Trans>Save</Trans>
          </ButtonText>
        </Button>
        <Prompt.Cancel />
      </Prompt.Actions>
    </>
  )
}
