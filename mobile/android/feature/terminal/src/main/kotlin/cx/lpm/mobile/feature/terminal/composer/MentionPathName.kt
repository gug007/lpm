package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * A path row's name in the "@" menu: the file or folder itself first, then where it lives,
 * dimmed and cut at its start, so deep rows stay easy to tell apart. Mirrors iOS's
 * MentionPathName.
 */
@Composable
internal fun MentionPathName(path: String, modifier: Modifier = Modifier) {
    val (name, folder) = pathParts(path)
    Row(
        modifier.clearAndSetSemantics { contentDescription = path },
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            name,
            fontSize = 14.sp,
            fontFamily = FontFamily.Monospace,
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis,
            modifier = Modifier.alignByBaseline()
        )
        if (folder.isNotEmpty()) {
            Text(
                folder,
                fontSize = 12.sp,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.StartEllipsis,
                modifier = Modifier.weight(1f).alignByBaseline()
            )
        }
    }
}

/** The file or folder's own name, then the folder it's in. */
internal fun pathParts(path: String): Pair<String, String> {
    val cut = path.removeSuffix("/").lastIndexOf('/')
    return if (cut < 0) path to "" else path.substring(cut + 1) to path.substring(0, cut)
}
