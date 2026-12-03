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
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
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
 * with its folder before its name, opening the project's review at what changed in
 * it; the file itself is the icon at its end.
 */
@Composable
internal fun ConversationTurnEndView(
    end: ConversationTurnEnd,
    actions: ConversationActions,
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
        end.changes?.let { ChangesCard(it, actions) }
    }
}

@Composable
private fun ChangesCard(changes: ConversationChanges, actions: ConversationActions) {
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
            val inProject = actions.projectPath(file.path)
            FileRow(
                file = file,
                folder = inProject?.substringBeforeLast('/', "")?.let {
                    if (it.isEmpty()) it else "$it/"
                }.orEmpty(),
                onReview = { actions.onReview(inProject) },
                onOpen = { actions.onOpenPath(file.path) }
            )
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
private fun FileRow(
    file: ConversationChanges.File,
    folder: String,
    onReview: () -> Unit,
    onOpen: () -> Unit
) {
    val colors = LpmTheme.colors
    val hint = stringResource(R.string.conversation_opens_changes)
    val counts = stringResource(R.string.conversation_changes, "${file.added}", "${file.removed}")
    val new = stringResource(R.string.conversation_new_file)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 40.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier
                .weight(1f)
                .heightIn(min = 40.dp)
                .clickableNoIndication(onReview)
                .clearAndSetSemantics {
                    contentDescription = listOfNotNull(
                        folder + file.name,
                        new.takeIf { file.created },
                        counts
                    ).joinToString(", ")
                    role = Role.Button
                    onClick(hint) {
                        onReview()
                        true
                    }
                },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.secondaryLabel)) { append(folder) }
                    append(file.name)
                },
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline.copy(fontFamily = FontFamily.Monospace),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.StartEllipsis
            )
            if (file.created) {
                Text(
                    text = new,
                    modifier = Modifier
                        .background(colors.green.copy(alpha = 0.14f), RoundedCornerShape(4.dp))
                        .padding(horizontal = 5.dp, vertical = 1.dp),
                    style = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.green
                )
            }
            DiffStat(file.added, file.removed)
        }
        val open = stringResource(R.string.conversation_open_named_file, file.name)
        Box(
            Modifier
                .size(width = 32.dp, height = 40.dp)
                .clickableNoIndication(onOpen)
                .clearAndSetSemantics {
                    contentDescription = open
                    role = Role.Button
                },
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_description),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
        }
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
