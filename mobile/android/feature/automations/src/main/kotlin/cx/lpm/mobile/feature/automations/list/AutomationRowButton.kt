package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R as AutomationsR
import cx.lpm.mobile.feature.automations.format.AutomationRowAction

/**
 * The row's one waiting action, outlined as the desktop list shows it: Retry runs again
 * and Fix opens the settings; Answer only marks the row, whose tap opens the question.
 */
@Composable
internal fun AutomationRowButton(
    action: AutomationRowAction,
    canRun: Boolean,
    onFix: () -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val retry = action == AutomationRowAction.Retry
    val enabled = !retry || canRun
    val ink = if (enabled) colors.label else colors.tertiaryLabel
    Row(
        modifier = modifier
            .clip(CircleShape)
            .border(1.dp, colors.separator, CircleShape)
            .then(
                if (action == AutomationRowAction.Answer) {
                    Modifier.clearAndSetSemantics {}
                } else {
                    Modifier.clickable(
                        enabled = enabled,
                        role = Role.Button,
                        onClick = if (retry) onRetry else onFix
                    )
                }
            )
            .padding(horizontal = 10.dp, vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (retry) {
            Icon(
                painter = painterResource(R.drawable.ic_refresh),
                contentDescription = null,
                tint = ink,
                modifier = Modifier.size(13.dp)
            )
        }
        Text(
            text = stringResource(
                when (action) {
                    AutomationRowAction.Answer -> AutomationsR.string.row_answer
                    AutomationRowAction.Fix -> AutomationsR.string.row_fix
                    AutomationRowAction.Retry -> AutomationsR.string.row_retry
                }
            ),
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            color = ink,
            maxLines = 1
        )
    }
}
