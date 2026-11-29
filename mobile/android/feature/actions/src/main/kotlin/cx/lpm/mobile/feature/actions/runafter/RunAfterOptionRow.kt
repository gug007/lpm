package cx.lpm.mobile.feature.actions.runafter

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.ui.CiStateIcon

/** One thing an action can wait for, with how it stands now (iOS `RunAfterOptionRow`). */
@Composable
internal fun RunAfterOptionRow(option: RunAfterOption, onPick: () -> Unit) {
    val colors = LpmTheme.colors
    ListRow(
        onClick = onPick,
        enabled = !option.disabled,
        leading = { OptionIcon(option) },
        leadingSlot = OptionSlot,
        trailing = {
            Text(option.now, style = LpmTheme.typography.footnote, color = colors.secondaryLabel)
        }
    ) {
        Text(
            option.label,
            style = LpmTheme.typography.body,
            color = if (option.disabled) colors.secondaryLabel else colors.label,
            modifier = Modifier.weight(1f)
        )
    }
}

// iOS's 22 pt icon frame and 10 pt gap, inside its wider row inset.
private val OptionSlot = ListLeadingSlot(width = 26.dp, spacing = 12.dp)

@Composable
private fun OptionIcon(option: RunAfterOption) {
    when (option.on) {
        "ciPassed" -> CiStateIcon(
            when {
                option.disabled -> CiCheck.State.PASS
                option.now.endsWith("failed") -> CiCheck.State.FAIL
                else -> CiCheck.State.PENDING
            }
        )

        else -> Icon(
            painter = painterResource(
                if (option.on ==
                    "agentFinished"
                ) {
                    R.drawable.ic_auto_awesome_fill
                } else {
                    R.drawable.ic_bolt
                }
            ),
            contentDescription = null,
            tint = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.size(22.dp)
        )
    }
}
