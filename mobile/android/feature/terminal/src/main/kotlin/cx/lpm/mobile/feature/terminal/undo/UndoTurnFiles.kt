package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.UndoFile
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

/**
 * The [files] an undo puts back, with what the agent did to them: one it made goes, one it
 * deleted comes back; then how many [more] there are. The names alone, but where two are the
 * same (the desktop's UndoTurnFiles).
 */
@Composable
internal fun UndoTurnFiles(files: List<UndoFile>, more: Int, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val names = remember(files) { UndoFile.names(files) }
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.06f), RoundedCornerShape(10.dp))
            .heightIn(max = 280.dp)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 12.dp)
    ) {
        files.forEachIndexed { index, file ->
            if (index > 0) HorizontalDivider(color = colors.separator)
            FileRow(file, names[index])
        }
        if (more > 0) {
            HorizontalDivider(color = colors.separator)
            Text(
                text = pluralStringResource(R.plurals.undo_files_more, more, more),
                modifier = Modifier.heightIn(min = 34.dp).wrapContentHeight(),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun FileRow(file: UndoFile, name: String) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium)
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 34.dp)
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = name,
            modifier = Modifier.weight(1f),
            style = style.copy(fontFamily = FontFamily.Monospace),
            color = colors.label,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis
        )
        when {
            file.created ->
                Text(stringResource(R.string.undo_files_deleted), color = colors.red, style = style)

            file.deleted -> Text(
                stringResource(R.string.undo_files_restored),
                color = colors.green,
                style = style
            )

            else -> DiffStat(file.added, file.removed)
        }
    }
}
