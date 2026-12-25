package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** A host written as user@host, without the user. */
fun sshServer(host: String): String = host.substringAfterLast('@')

/**
 * The server an SSH project runs on, beside its name. A host written as user@host shows
 * only the host.
 */
@Composable
fun SshBadge(host: String, modifier: Modifier = Modifier, showsHost: Boolean = true) {
    val server = sshServer(host)
    val label = if (server.isEmpty()) {
        stringResource(R.string.ui_ssh_badge_label_unnamed)
    } else {
        stringResource(R.string.ui_ssh_badge_label, server)
    }
    val colors = LpmTheme.colors
    Row(
        modifier = modifier
            .clearAndSetSemantics { contentDescription = label }
            .background(colors.tertiarySystemFill, RoundedCornerShape(5.dp))
            .padding(horizontal = 5.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_dns),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(10.dp)
        )
        Text(
            text = if (showsHost && server.isNotEmpty()) {
                stringResource(R.string.ui_ssh_badge_host, server)
            } else {
                stringResource(R.string.ui_ssh_badge)
            },
            style = barTitleLineStyle(FontWeight.Medium),
            color = colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
