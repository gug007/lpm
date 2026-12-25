package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.ActionCommand

/** "Run X?", with the command it is about to run and the answers in it. */
@Composable
fun RunConfirmAlert(
    action: Action,
    values: Map<String, String>,
    onRun: () -> Unit,
    onDismiss: () -> Unit
) {
    val command = ActionCommand.shown(action, values)
    LpmAlert(
        title = stringResource(R.string.ui_run_confirm, action.label),
        buttons = listOf(
            AlertButton(stringResource(R.string.ui_run), onClick = onRun),
            AlertButton(stringResource(R.string.ui_run_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss,
        textField = if (command.isEmpty()) null else ({ CommandBox(command) })
    )
}

@Composable
private fun CommandBox(command: String) {
    Text(
        text = command,
        style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
        color = LpmTheme.colors.label,
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(max = 120.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(LpmTheme.colors.tertiarySystemFill)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 10.dp)
    )
}
