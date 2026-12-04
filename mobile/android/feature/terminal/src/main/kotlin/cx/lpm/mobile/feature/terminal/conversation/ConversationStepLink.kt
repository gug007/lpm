package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * The page a step made or changed, after its line's chevron, a control of its own: Open,
 * in the browser. [name] is what the page is, for a screen reader: the step's subject. The
 * iOS ConversationStepLink.
 */
@Composable
internal fun ConversationStepLink(url: String, name: String) {
    val uri = LocalUriHandler.current
    val tint = LpmTheme.colors.tint
    val said = if (name.isEmpty()) {
        stringResource(R.string.conversation_open_link)
    } else {
        stringResource(R.string.conversation_open_named_link, name)
    }
    Box(
        Modifier
            .clickable(interactionSource = null, indication = null, role = Role.Button) {
                runCatching { uri.openUri(url) }
            }
            .clearAndSetSemantics { contentDescription = said }
            .widthIn(min = 48.dp)
            .heightIn(min = 24.dp)
            .padding(start = 8.dp),
        contentAlignment = Alignment.CenterEnd
    ) {
        Row(
            Modifier
                .background(tint.copy(alpha = 0.12f), CircleShape)
                .padding(horizontal = 8.dp, vertical = 3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.conversation_open_link),
                style = LpmTheme.typography.caption1,
                fontWeight = FontWeight.Medium,
                color = tint,
                maxLines = 1
            )
            Icon(
                painterResource(DesignR.drawable.ic_arrow_outward),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(12.dp)
            )
        }
    }
}
