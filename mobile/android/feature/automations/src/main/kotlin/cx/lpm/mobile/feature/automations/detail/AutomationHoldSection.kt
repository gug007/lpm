package cx.lpm.mobile.feature.automations.detail

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R as AutomationsR

/**
 * Why an automation that works in a copy has stopped: the last run's copy is still there.
 * Under it, the ways to look that copy over and to let it go (iOS `AutomationHoldSection`).
 */
@Composable
fun AutomationHoldSection(
    hold: HoldUi,
    actions: AutomationDetailActions,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    ListSection(modifier) {
        ListRow {
            Icon(
                painter = painterResource(R.drawable.ic_schedule),
                contentDescription = null,
                tint = colors.orange,
                modifier = Modifier
                    .align(Alignment.Top)
                    .padding(top = 1.dp)
                    .size(18.dp)
            )
            Spacer(Modifier.width(10.dp))
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) {
                        append("${hold.since}.")
                    }
                    append(" ")
                    withStyle(SpanStyle(color = colors.secondaryLabel)) { append(hold.text) }
                },
                style = LpmTheme.typography.subheadline
            )
        }
        hold.copy?.let { copy ->
            ListRow(
                onClick = { actions.openCopy(copy) },
                trailing = { DisclosureChevron() }
            ) {
                Text(
                    text = stringResource(AutomationsR.string.detail_open_copy),
                    style = LpmTheme.typography.body,
                    color = colors.tint,
                    modifier = Modifier.weight(1f)
                )
            }
            ButtonRow(
                text = stringResource(AutomationsR.string.detail_remove_copy),
                onClick = { actions.removeCopy(copy) },
                destructive = true
            )
        }
    }
}
