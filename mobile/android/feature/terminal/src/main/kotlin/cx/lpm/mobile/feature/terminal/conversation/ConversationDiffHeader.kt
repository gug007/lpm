package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

/**
 * The file an edit changed, as its change's header names it: [path] as the agent named
 * it, and [shown] as the project knows it.
 */
internal data class ConversationDiffFile(
    val path: String,
    val shown: String,
    val added: Int?,
    val removed: Int?
) {
    companion object {
        /** Only an edit with a file. */
        fun of(tool: ConversationTool, projectPath: (String) -> String?): ConversationDiffFile? {
            if (tool.what != "edit" || tool.path.isEmpty()) return null
            return ConversationDiffFile(
                tool.path,
                projectPath(tool.path) ?: tool.path,
                tool.added,
                tool.removed
            )
        }
    }
}

/**
 * The file an edit changed, over its diff: its name, the folder it's in, how many lines
 * went in and out, and the way to the file and its path.
 */
@Composable
internal fun ConversationDiffHeader(
    file: ConversationDiffFile,
    onOpenPath: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val flash = rememberCopyFlash()
    val name = file.shown.substringAfterLast('/')
    val folder = file.shown.removeSuffix(name)
    val mono = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 32.dp)
            .padding(start = 10.dp, end = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier.weight(1f).semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = name,
                style = mono.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (folder.isNotEmpty()) {
                Text(
                    text = folder,
                    modifier = Modifier.weight(1f, fill = false),
                    style = mono,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.StartEllipsis
                )
            }
        }
        if (file.added != null || file.removed != null) {
            DiffStat(file.added ?: 0, file.removed ?: 0)
        }
        Row(
            Modifier
                .clickable(role = Role.Button) { onOpenPath(file.path) }
                .heightIn(min = 28.dp)
                .padding(horizontal = 6.dp),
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
                text = stringResource(R.string.conversation_diff_open),
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
        Box(
            Modifier
                .size(28.dp)
                .clickable(role = Role.Button) { flash.copy(file.path) },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(flash.icon),
                contentDescription = stringResource(
                    if (flash.copied) {
                        R.string.conversation_copied
                    } else {
                        R.string.conversation_copy_path
                    }
                ),
                tint = if (flash.copied) colors.green else colors.secondaryLabel,
                modifier = Modifier.size(14.dp)
            )
        }
    }
}
