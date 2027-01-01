import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {logger} from '#/logger'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {FormError} from '#/components/forms/FormError'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {device, useStorage} from '#/storage'
import {downloadAppUpdate, installAppUpdate} from './api'
import {type AppUpdate} from './info'

/** Offers a version, downloads it and hands it to Android. */
export function AppUpdatePrompt({
  control,
  update,
}: {
  control: Prompt.PromptControlProps
  update: AppUpdate | undefined
}) {
  return (
    <Prompt.Outer control={control} testID="appUpdatePrompt">
      {update && <AppUpdatePromptInner control={control} update={update} />}
    </Prompt.Outer>
  )
}

function AppUpdatePromptInner({
  control,
  update,
}: {
  control: Prompt.PromptControlProps
  update: AppUpdate
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const [login] = useStorage(device, ['appUpdateLogin'])
  const [, setDismissed] = useStorage(device, ['appUpdateDismissed'])
  const [progress, setProgress] = useState<number>()
  const [error, setError] = useState<string>()
  const download = useRef<AbortController>(null)
  const isDownloading = progress !== undefined

  useEffect(() => () => download.current?.abort(), [])

  const install = async () => {
    const controller = new AbortController()
    download.current = controller
    setError(undefined)
    setProgress(0)
    try {
      const file = await downloadAppUpdate(update, login, {
        signal: controller.signal,
        onProgress: setProgress,
      })
      if (controller.signal.aborted) return
      setProgress(undefined)
      await installAppUpdate(file)
    } catch (e) {
      if (controller.signal.aborted) return
      logger.warn('appUpdate: failed', {safeMessage: e})
      setProgress(undefined)
      setError(
        l`The update didn’t work. Check your connection and free storage, then try again.`,
      )
    }
  }

  const size = i18n.number(update.size / 1_000_000, {
    maximumFractionDigits: 0,
    style: 'unit',
    unit: 'megabyte',
  })
  const percent = i18n.number(progress ?? 0, {
    maximumFractionDigits: 0,
    style: 'percent',
  })

  return (
    <>
      <Prompt.Content>
        <Prompt.TitleText>
          <Trans>Update available</Trans>
        </Prompt.TitleText>
        <Prompt.DescriptionText>
          <Trans>
            {BRAND.name} {update.version} ({update.versionCode}) is ready. The
            download is {size}.
          </Trans>
        </Prompt.DescriptionText>
        {!!update.notes && (
          <Text emoji style={[a.text_md, a.leading_snug, a.pb_lg]}>
            {update.notes}
          </Text>
        )}
        {isDownloading && (
          <View style={[a.gap_xs, a.pb_lg]}>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={l`Downloading the update`}
              accessibilityHint=""
              accessibilityValue={{
                min: 0,
                max: 100,
                now: Math.round(progress * 100),
              }}
              style={[
                a.rounded_full,
                a.overflow_hidden,
                t.atoms.bg_contrast_50,
                {height: 8},
              ]}>
              <View
                style={[
                  a.h_full,
                  a.rounded_full,
                  {
                    width: `${progress * 100}%`,
                    backgroundColor: t.palette.primary_500,
                  },
                ]}
              />
            </View>
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              <Trans>Downloading… {percent}</Trans>
            </Text>
          </View>
        )}
        <FormError error={error} />
      </Prompt.Content>
      <Prompt.Actions>
        {isDownloading ? (
          <Button
            label={l`Cancel`}
            size="large"
            color="secondary"
            onPress={() => {
              download.current?.abort()
              setProgress(undefined)
            }}>
            <ButtonText>
              <Trans>Cancel</Trans>
            </ButtonText>
          </Button>
        ) : (
          <>
            <Button
              testID="appUpdateInstall"
              label={l`Install the update`}
              size="large"
              color="primary"
              onPress={() => void install()}>
              <ButtonText>
                <Trans>Install</Trans>
              </ButtonText>
            </Button>
            <Button
              label={l`Not now`}
              size="large"
              color="secondary"
              onPress={() =>
                control.close(() => setDismissed(update.versionCode))
              }>
              <ButtonText>
                <Trans>Not now</Trans>
              </ButtonText>
            </Button>
          </>
        )}
      </Prompt.Actions>
    </>
  )
}
