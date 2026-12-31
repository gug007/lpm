package cx.lpm.mobile.feature.config.add

import android.content.ClipData
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.config.SshCheckState
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.SshQuestion
import cx.lpm.mobile.feature.config.R
import kotlinx.coroutines.launch

/** What the alerts over the form can answer the server's check with. */
class SshCheckActions(
    val onAddAnyway: () -> Unit,
    val onFaultTold: () -> Unit,
    val onTrust: () -> Unit,
    val onClear: () -> Unit
)

/**
 * What trying a server before its project is added came to: what to fix, or what only
 * the person can answer.
 */
@Composable
internal fun SshCheckAlerts(state: SshCheckState, host: String, actions: SshCheckActions) {
    val fault = state.fault
    if (state.tellingFault && fault != null) {
        LpmAlert(
            title = stringResource(R.string.config_add_failed),
            message = fault.words,
            buttons = listOf(
                AlertButton(
                    stringResource(R.string.config_ssh_add_anyway),
                    onClick = actions.onAddAnyway
                ),
                AlertButton(stringResource(R.string.ok), AlertRole.Cancel)
            ),
            onDismissRequest = actions.onFaultTold
        )
    }
    when (val question = state.question) {
        is SshQuestion.Trust -> TrustAlert(question, host, actions)
        is SshQuestion.Changed -> ChangedAlert(question.command, host, actions)
        null -> Unit
    }
}

// The buttons clear the question themselves: trusting asks again right away.
@Composable
private fun TrustAlert(question: SshQuestion.Trust, host: String, actions: SshCheckActions) {
    val fingerprint = question.fingerprint
    val type = question.keyType
    LpmAlert(
        title = stringResource(R.string.config_ssh_trust_title, host),
        message = when {
            fingerprint == null -> stringResource(R.string.config_ssh_trust_unread)

            type == null -> stringResource(R.string.config_ssh_trust_print, host, fingerprint)

            else -> stringResource(
                R.string.config_ssh_trust_print_typed,
                host,
                type,
                fingerprint,
                type.lowercase()
            )
        },
        buttons = listOf(
            AlertButton(stringResource(R.string.config_ssh_trust), onClick = actions.onTrust),
            AlertButton(
                stringResource(R.string.cancel),
                AlertRole.Cancel,
                onClick = actions.onClear
            )
        ),
        onDismissRequest = {}
    )
}

@Composable
private fun ChangedAlert(command: String?, host: String, actions: SshCheckActions) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val copy = command?.let {
        AlertButton(stringResource(R.string.config_ssh_copy_command)) {
            scope.launch {
                clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(it, it)))
                actions.onClear()
            }
        }
    }
    LpmAlert(
        title = stringResource(R.string.config_ssh_changed_title, host),
        message = if (command == null) {
            stringResource(R.string.config_ssh_changed_entry, host)
        } else {
            stringResource(R.string.config_ssh_changed_command, host, command)
        },
        buttons = listOfNotNull(
            copy,
            AlertButton(stringResource(R.string.ok), AlertRole.Cancel, onClick = actions.onClear)
        ),
        onDismissRequest = {}
    )
}
