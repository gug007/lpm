package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R as AutomationsR

/** Over the list while nothing starts by itself, and [until] when that is ("" unknown). */
@Composable
internal fun AutomationPauseBanner(
    until: String,
    busy: Boolean,
    onResume: () -> Unit,
    modifier: Modifier = Modifier
) {
    ListSection(modifier) {
        ListRow {
            Icon(
                painter = painterResource(R.drawable.ic_pause_fill),
                contentDescription = null,
                tint = LpmTheme.colors.orange,
                modifier = Modifier.size(15.dp)
            )
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = if (until.isEmpty()) {
                        stringResource(AutomationsR.string.automations_paused)
                    } else {
                        stringResource(AutomationsR.string.automations_paused_until, until)
                    },
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold)
                )
                Text(
                    text = stringResource(
                        if (until.isEmpty()) {
                            AutomationsR.string.automations_paused_hint
                        } else {
                            AutomationsR.string.automations_paused_until_hint
                        }
                    ),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
            Spacer(Modifier.width(12.dp))
            CapsuleButton(
                text = stringResource(AutomationsR.string.automations_resume),
                onClick = onResume,
                enabled = !busy,
                textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
}
