import {useEffect} from 'react'
import {type StyleProp, type ViewStyle} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {usePreferencesQuery} from '#/state/queries/preferences'
import {useSession} from '#/state/session'
import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import * as Admonition from '#/components/Admonition'
import {ButtonText} from '#/components/Button'
import * as Prompt from '#/components/Prompt'
import {account} from '#/storage'

/**
 * Whether the app runs on default preferences because the host refuses the
 * real ones. Undefined while that is not known.
 */
function useIsRefused(): boolean | undefined {
  const {currentAccount} = useSession()
  const {data: preferences} = usePreferencesQuery()
  /* After a sign-in with password, older data may still say otherwise */
  if (!currentAccount?.isOauthSession) return false
  return preferences && !!preferences.isRefused
}

function useSignInWithPassword() {
  const {currentAccount} = useSession()
  const {requestSwitchToAccount} = useLoggedOutViewControls()
  return () => requestSwitchToAccount({requestedAccount: currentAccount?.did})
}

/**
 * Says once per account that its settings are missing. From then on, its
 * sign-in starts with the password, see `OAuthSignin`.
 */
export function RefusedPreferencesPrompt() {
  const {t: l} = useLingui()
  const control = Prompt.usePromptControl()
  const {currentAccount} = useSession()
  const isRefused = useIsRefused()
  const signInWithPassword = useSignInWithPassword()
  const did = currentAccount?.isOauthSession ? currentAccount.did : undefined

  useEffect(() => {
    if (!did || isRefused === undefined) return
    const wasRefused = account.get([did, 'preferencesRefused'])
    if (isRefused && !wasRefused) {
      account.set([did, 'preferencesRefused'], true)
      control.open()
    } else if (!isRefused && wasRefused) {
      account.remove([did, 'preferencesRefused'])
    }
  }, [did, isRefused, control])

  return (
    <Prompt.Basic
      control={control}
      title={l`Please sign in with your password`}
      description={l`Your provider doesn’t fully support the way you signed in. Your Following feed may not load, and your muted words, filters and saved feeds don’t apply. With your password, everything works as usual.`}
      confirmButtonCta={l`Sign in with password`}
      cancelButtonCta={l`Not now`}
      onConfirm={signInWithPassword}
    />
  )
}

/** The same as a lasting notice, for the settings. */
export function RefusedPreferencesNotice({
  style,
}: {
  style?: StyleProp<ViewStyle>
}) {
  const {t: l} = useLingui()
  const isRefused = useIsRefused()
  const signInWithPassword = useSignInWithPassword()

  if (!isRefused) return null

  return (
    <Admonition.Outer type="warning" style={style}>
      <Admonition.Row>
        <Admonition.Icon />
        <Admonition.Content>
          <Admonition.Text>
            <Trans>
              Your provider doesn’t fully support the way you signed in. Your
              Following feed may not load, muted words, filters and saved feeds
              don’t apply, and changes to your settings can’t be saved.
            </Trans>
          </Admonition.Text>
        </Admonition.Content>
        <Admonition.Button
          label={l`Sign in with password`}
          onPress={signInWithPassword}>
          <ButtonText>
            <Trans>Sign in with password</Trans>
          </ButtonText>
        </Admonition.Button>
      </Admonition.Row>
    </Admonition.Outer>
  )
}
