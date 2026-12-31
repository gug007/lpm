package cx.lpm.mobile.feature.config.add

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.config.R
import cx.lpm.mobile.feature.config.ui.UrlKeyboard

/** The server's host, or a whole ssh command that fills in the fields it names. */
@Composable
internal fun SshHostField(
    draft: AddProjectDraft,
    color: Color,
    onHost: (String) -> Unit,
    onLeave: () -> Unit
) {
    var typing by remember { mutableStateOf(false) }
    // Said once the field has been left, not while it's typed.
    val problem = if (typing) null else sshHostProblem(draft.host)
    val cameFrom = draft.hostCameFrom
    ListRow {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            PlainTextField(
                value = draft.host,
                onValueChange = onHost,
                placeholder = stringResource(R.string.config_ssh_host),
                keyboardOptions = UrlKeyboard,
                textColor = color,
                modifier = Modifier.onFocusChanged {
                    typing = it.isFocused
                    if (!it.isFocused) onLeave()
                }
            )
            when {
                problem != null -> Text(
                    text = when (problem) {
                        is SshHostProblem.Option ->
                            stringResource(R.string.config_ssh_host_option, problem.option)

                        SshHostProblem.Unreadable -> stringResource(R.string.config_ssh_host_hint)
                    },
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.orange
                )

                cameFrom != null -> Text(
                    text = stringResource(R.string.config_ssh_host_from, cameFrom),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
    }
}
