package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.AgentAskFolder
import cx.lpm.mobile.feature.terminal.R

/**
 * Under a title naming the file a question is about: the folder it's in, as the project
 * knows it, the ways to it, and Wrap for a long line ([wraps]). [opens], it's
 * there already, to open where the edit starts ([changedAt]). iOS `ConversationAskFile`, the desktop's.
 */
@Composable
internal fun ConversationAskFile(
    path: String,
    opens: Boolean,
    wraps: Boolean,
    actions: ConversationActions,
    changedAt: () -> Int,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val caption = LpmTheme.typography.caption1
    val onOpen = openAtChange(path, changedAt, actions.onOpenPath)
    Row(
        modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        AgentAskFolder(
            actions.projectPath(path) ?: path,
            Modifier.weight(1f, fill = false).padding(end = 4.dp)
        )
        if (opens) {
            Row(
                Modifier
                    .clickable(role = Role.Button, onClick = onOpen)
                    .heightIn(min = 28.dp)
                    .padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_description),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    text = stringResource(R.string.conversation_open_file),
                    style = caption.copy(fontWeight = FontWeight.Medium),
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
        }
        CopyFlashButton(
            label = stringResource(R.string.conversation_copy_path),
            onCopy = { it.copy(path) }
        )
        if (wraps) ConversationWrapButton()
    }
}
