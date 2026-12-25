package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.feature.commands.R

/**
 * What the MCP servers screens ask before they remove a server, or write a secret into a
 * file that's usually committed (iOS `McpConfirm`, the desktop's McpConfirm).
 */
internal sealed interface McpConfirm {
    data class Remove(val row: McpServerRow) : McpConfirm

    data class Secret(val keys: List<String>) : McpConfirm
}

@Composable
internal fun McpConfirmAlert(
    confirm: McpConfirm?,
    onConfirm: (McpConfirm) -> Unit,
    onDismiss: () -> Unit
) {
    confirm ?: return
    val title = when (confirm) {
        is McpConfirm.Remove -> removeTitle(confirm.row)
        is McpConfirm.Secret -> stringResource(R.string.mcp_secret_title)
    }
    val body = when (confirm) {
        is McpConfirm.Remove -> stringResource(
            R.string.mcp_remove_body,
            andList(confirm.row.files)
        )

        is McpConfirm.Secret -> stringResource(
            R.string.mcp_secret_body,
            confirm.keys.joinToString(", ")
        )
    }
    val label = when (confirm) {
        is McpConfirm.Remove -> stringResource(R.string.mcp_remove)
        is McpConfirm.Secret -> stringResource(R.string.mcp_save_anyway)
    }
    LpmAlert(
        title = title,
        message = body,
        buttons = listOf(
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
            AlertButton(
                label,
                if (confirm is McpConfirm.Secret) AlertRole.Default else AlertRole.Destructive
            ) {
                onConfirm(confirm)
            }
        ),
        onDismissRequest = onDismiss
    )
}
