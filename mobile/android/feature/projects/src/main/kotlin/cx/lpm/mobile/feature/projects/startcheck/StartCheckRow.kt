package cx.lpm.mobile.feature.projects.startcheck

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.StartItem
import cx.lpm.mobile.feature.projects.R

/**
 * One thing a start is missing: what was found, and the button that sorts it out with the
 * command it runs on the Mac (iOS `StartCheckRow`).
 */
@Composable
internal fun StartCheckRow(item: StartItem, busy: Boolean, onFix: () -> Unit) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    ListRow(
        verticalPadding = 10.dp,
        trailing = {
            val action = item.action
            when {
                busy -> ActivityIndicator()

                action != null -> CapsuleButton(
                    text = if (item.started) {
                        stringResource(R.string.start_check_run_again)
                    } else {
                        action
                    },
                    onClick = onFix
                )
            }
        }
    ) {
        Column(
            Modifier.padding(end = 12.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            Text(
                item.title,
                style = type.body.copy(fontWeight = FontWeight.Medium),
                color = colors.label
            )
            val detail = if (item.started) {
                stringResource(R.string.start_check_started)
            } else {
                item.detail
            }
            if (detail.isNotEmpty()) {
                Text(detail, style = type.footnote, color = colors.secondaryLabel)
            }
            item.command?.let {
                Text(
                    it,
                    style = type.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
