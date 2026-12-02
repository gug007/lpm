package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationTurnEnd
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

private const val FOLDED_FILES = 5

/**
 * Under a finished turn: how long the agent worked, and the files it changed, each
 * opening the file.
 */
@Composable
internal fun ConversationTurnEndView(
    end: ConversationTurnEnd,
    onOpenPath: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        end.worked?.let { worked ->
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_schedule),
                    contentDescription = null,
                    tint = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = stringResource(
                        R.string.conversation_worked,
                        formatDuration(worked.roundToLong())
                    ),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        end.changes?.let { ChangesCard(it, onOpenPath) }
    }
}

@Composable
private fun ChangesCard(changes: ConversationChanges, onOpenPath: (String) -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val colors = LpmTheme.colors
    val count = changes.files.size
    val shown = if (expanded) changes.files else changes.files.take(FOLDED_FILES)
    val title = pluralStringResource(R.plurals.conversation_files_changed, count, count)
    val spokenCounts = stringResource(
        R.string.conversation_changes,
        "${changes.added}",
        "${changes.removed}"
    )
    Column(
        Modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp)
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 36.dp)
                .clearAndSetSemantics { contentDescription = "$title, $spokenCounts" },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = title,
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            DiffStat(changes.added, changes.removed)
        }
        shown.forEach { file ->
            Divider()
            FileRow(file, onOpen = { onOpenPath(file.path) })
        }
        if (count > FOLDED_FILES) {
            Divider()
            Box(Modifier.heightIn(min = 36.dp), contentAlignment = Alignment.CenterStart) {
                LinkButton(
                    text = if (expanded) {
                        stringResource(R.string.conversation_show_less)
                    } else {
                        stringResource(R.string.conversation_show_all_files, "$count")
                    },
                    onClick = { expanded = !expanded },
                    color = colors.secondaryLabel,
                    textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
                )
            }
        }
    }
}

@Composable
private fun FileRow(file: ConversationChanges.File, onOpen: () -> Unit) {
    val colors = LpmTheme.colors
    val hint = stringResource(R.string.conversation_opens_file)
    val counts = stringResource(R.string.conversation_changes, "${file.added}", "${file.removed}")
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp)
            .clickableNoIndication(onOpen)
            .clearAndSetSemantics {
                contentDescription = "${file.name}, $counts"
                role = Role.Button
                onClick(hint) {
                    onOpen()
                    true
                }
            },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_description),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = file.name,
            modifier = Modifier.weight(1f),
            style = LpmTheme.typography.subheadline.copy(fontFamily = FontFamily.Monospace),
            color = colors.label,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis
        )
        DiffStat(file.added, file.removed)
        DisclosureChevron(Modifier.width(12.dp))
    }
}

@Composable
private fun Divider() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(0.5.dp)
            .background(LpmTheme.colors.separator)
    )
}
