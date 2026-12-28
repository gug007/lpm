package cx.lpm.mobile.feature.projects.remove

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyActivity
import cx.lpm.mobile.feature.projects.R

@Composable
internal fun RemoveCopyRow(copy: CopyRemoval, ticked: Boolean, onToggle: () -> Unit) {
    val colors = LpmTheme.colors
    val doing = remember(copy.project) {
        CopyActivity.of(copy.project, System.currentTimeMillis())?.label
    }
    ListRow(modifier = Modifier.semantics { selected = ticked }, onClick = onToggle) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(
                painterResource(
                    if (ticked) {
                        DesignR.drawable.ic_check_circle_fill
                    } else {
                        DesignR.drawable.ic_circle
                    }
                ),
                contentDescription = null,
                tint = if (ticked) colors.tint else colors.secondaryLabel,
                modifier = Modifier.size(22.dp)
            )
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    copy.project.label,
                    style = LpmTheme.typography.body,
                    color = if (ticked) colors.label else colors.secondaryLabel
                )
                if (copy.project.worktree) {
                    Note(
                        stringResource(R.string.project_remove_row_branch, copy.project.lpmBranch),
                        colors.secondaryLabel
                    )
                }
                if (!copy.checking) rowNote(copy)?.let { Note(it, colors.orange) }
                doing?.let { Note(it, colors.orange) }
            }
        }
    }
}

@Composable
private fun Note(text: String, color: Color) {
    Text(text, style = LpmTheme.typography.footnote, color = color)
}
