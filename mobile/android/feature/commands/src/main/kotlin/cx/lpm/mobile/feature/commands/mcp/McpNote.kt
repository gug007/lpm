package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * Something to know about a server, in amber, and the way out of it (the desktop's
 * McpSecretNote and McpBlockedNote).
 */
@Composable
internal fun McpNote(
    text: String,
    modifier: Modifier = Modifier,
    action: String? = null,
    onAction: () -> Unit = {}
) {
    val orange = LpmTheme.colors.orange
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_warning_fill),
                contentDescription = null,
                tint = orange,
                modifier = Modifier.size(16.dp)
            )
            Text(text = text, style = LpmTheme.typography.footnote, color = orange)
        }
        if (action != null) CapsuleButton(text = action, onClick = onAction, color = orange)
    }
}
