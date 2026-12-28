package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopySetup
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.projects.R

/**
 * Over the tabs of a copy whose install or setup script still runs on the Mac: what that
 * is, for how long, what it prints, and Stop.
 */
@Composable
internal fun CopySetupSection(
    setup: CopySetup,
    state: CopyWorkUiState,
    onShowOutput: () -> Unit,
    onStop: () -> Unit
) {
    ListSection(
        footer = stringResource(R.string.copy_setup_footer),
        spacing = ListSectionSpacing.Compact
    ) {
        ListRow {
            ActivityIndicator(size = ActivityIndicatorSize.Small)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row {
                    Text(
                        stringResource(R.string.copy_setup_running),
                        style = LpmTheme.typography.body,
                        modifier = Modifier
                            .weight(1f)
                            .alignByBaseline()
                    )
                    Spacer(Modifier.width(8.dp))
                    ElapsedText(
                        since = setup.startedAt,
                        until = null,
                        precise = true,
                        style = LpmTheme.typography.subheadline,
                        color = LpmTheme.colors.secondaryLabel,
                        modifier = Modifier.alignByBaseline()
                    )
                }
                Text(
                    setup.command,
                    style = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        if (state.canReadSetup) {
            ButtonRow(
                text = stringResource(R.string.copy_setup_show_output),
                onClick = onShowOutput
            )
            ButtonRow(
                text = stringResource(
                    if (state.stopping) R.string.copy_setup_stopping else R.string.copy_setup_stop
                ),
                onClick = onStop,
                enabled = !state.stopping,
                destructive = true
            )
        }
    }
}
