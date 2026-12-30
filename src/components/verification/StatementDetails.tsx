import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {type ResolvedStatement} from '#/lib/verification/statement'
import {atoms as a, useTheme} from '#/alf'
import {Flag_Stroke2_Corner0_Rounded as FlagIcon} from '#/components/icons/Flag'
import {Text} from '#/components/Typography'

/** The office a verified account holds or runs for, and until when. */
export function StatementDetails({
  statement,
}: {
  statement: ResolvedStatement | undefined
}) {
  const t = useTheme()
  const {i18n} = useLingui()
  if (!statement?.title) return null
  const end =
    statement.validUntil &&
    i18n.date(new Date(statement.validUntil), {dateStyle: 'long'})
  return (
    <View style={[a.flex_row, a.gap_sm, a.pb_lg]}>
      <View style={[a.pt_2xs]}>
        <FlagIcon width={16} fill={t.atoms.text_contrast_medium.color} />
      </View>
      <View style={[a.flex_1]}>
        <Text style={[a.text_md, a.leading_snug, a.font_semi_bold]}>
          {statement.title}
        </Text>
        {end ? (
          <Text style={[a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans>Confirmed until {end}</Trans>
          </Text>
        ) : null}
      </View>
    </View>
  )
}
