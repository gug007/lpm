package cx.lpm.mobile.feature.notes.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.NoteFile
import cx.lpm.mobile.feature.notes.format.noteSizeText

/** An attachment a search found by its name, and its size. */
@Composable
internal fun NoteHitFile(file: NoteFile, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_attach_file),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = file.name,
            style = style,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
        Text(
            text = noteSizeText(file.size),
            style = style,
            color = colors.secondaryLabel,
            maxLines = 1
        )
    }
}
