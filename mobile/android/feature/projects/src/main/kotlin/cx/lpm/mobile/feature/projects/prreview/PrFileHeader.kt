package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrFile
import cx.lpm.mobile.core.ui.GitStatusBadge
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.projects.R

/**
 * A pull request file's bar in Files changed (iOS `PrFileHeader`): its status, name over
 * folder, how many notes you left on it and its +N −M. Tapping it folds the file.
 */
@Composable
internal fun PrFileHeader(file: PrFile, notes: Int, folded: Boolean, onToggle: () -> Unit) {
    val colors = LpmTheme.colors
    val turn by animateFloatAsState(if (folded) -90f else 0f, label = "fold")
    val hint = stringResource(if (folded) R.string.pr_file_show else R.string.pr_file_hide)
    Row(
        Modifier
            .fillMaxWidth()
            .background(colors.systemBackground)
            .clickableNoIndication(onClick = onToggle, onClickLabel = hint)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_keyboard_arrow_down),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier
                .size(18.dp)
                .rotate(turn)
        )
        GitStatusBadge(file.status)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                file.name,
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.MiddleEllipsis
            )
            if (file.directory.isNotEmpty()) {
                Text(
                    file.directory,
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.StartEllipsis
                )
            }
        }
        if (notes > 0) {
            val spoken = pluralStringResource(R.plurals.pr_notes, notes, notes)
            Row(
                Modifier.clearAndSetSemantics { contentDescription = spoken },
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_chat_bubble_fill),
                    contentDescription = null,
                    tint = colors.orange,
                    modifier = Modifier.size(13.dp)
                )
                Text(
                    "$notes",
                    style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.orange
                )
            }
        }
        DiffStat(added = file.additions, removed = file.deletions)
    }
}
