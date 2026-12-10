package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.commands.McpToast
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.feature.commands.R
import kotlinx.coroutines.delay

/**
 * What the MCP servers screens ask before they drop unsaved changes, remove a server, or
 * write a secret into a file that's usually committed (iOS `McpConfirm`, the desktop's
 * McpConfirm).
 */
internal sealed interface McpConfirm {
    data object Discard : McpConfirm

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
        McpConfirm.Discard -> stringResource(R.string.mcp_discard_title)
        is McpConfirm.Remove -> stringResource(R.string.mcp_remove_title, confirm.row.name)
        is McpConfirm.Secret -> stringResource(R.string.mcp_secret_title)
    }
    val body = when (confirm) {
        McpConfirm.Discard -> stringResource(R.string.mcp_discard_body)

        is McpConfirm.Remove -> confirm.row.sources.size.let { n ->
            if (n == 1) {
                stringResource(R.string.mcp_remove_body_one)
            } else {
                stringResource(R.string.mcp_remove_body_many, n)
            }
        }

        is McpConfirm.Secret -> stringResource(
            R.string.mcp_secret_body,
            confirm.keys.joinToString(", ")
        )
    }
    val label = when (confirm) {
        McpConfirm.Discard -> stringResource(R.string.mcp_discard)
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

/** The store's toast at the foot of [content], gone after a few seconds (iOS `mcpToast`). */
@Composable
internal fun McpToastHost(
    toast: McpToast?,
    onDismiss: (Long) -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(toast?.id) {
        val shown = toast ?: return@LaunchedEffect
        delay(VISIBLE_MS)
        dismiss(shown.id)
    }
    Box(modifier) {
        content()
        AnimatedContent(
            targetState = toast,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth(),
            contentAlignment = Alignment.BottomCenter,
            transitionSpec = { fadeIn(tween(FADE_MS)) togetherWith fadeOut(tween(FADE_MS)) },
            label = "mcp-toast"
        ) { shown ->
            if (shown != null) ToastCapsule(shown)
        }
    }
}

@Composable
private fun ToastCapsule(toast: McpToast) {
    val colors = LpmTheme.colors
    Row(
        modifier = Modifier
            .padding(start = 16.dp, end = 16.dp, bottom = 12.dp)
            .background(Color.Black.copy(alpha = 0.8f), RoundedCornerShape(50))
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(horizontal = 14.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(if (toast.failed) WarningIcon else DoneIcon),
            contentDescription = null,
            tint = if (toast.failed) colors.orange else colors.green,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = toast.text,
            style = LpmTheme.typography.footnote,
            color = Color.White,
            maxLines = 3
        )
    }
}

private val WarningIcon = DesignR.drawable.ic_warning_fill
private val DoneIcon = DesignR.drawable.ic_check_circle_fill
private const val VISIBLE_MS = 6_000L
private const val FADE_MS = 200
