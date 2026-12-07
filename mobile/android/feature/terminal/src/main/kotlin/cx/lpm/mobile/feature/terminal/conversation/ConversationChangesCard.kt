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
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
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
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

private const val FOLDED_FILES = 5

/**
 * The files a turn changed, each with its folder before its name, opening what the turn's
 * edits did to it under its row, read only then; the file itself is the icon at its end.
 * The first few show until the reader asks for all.
 */
@Composable
internal fun ConversationChangesCard(
    changes: ConversationChanges,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var opened by remember { mutableStateOf(emptySet<String>()) }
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
        modifier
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
            val folds = file.edits.isNotEmpty()
            val open = folds && file.path in opened
            FileRow(
                file = file,
                folder = inProject?.substringBeforeLast('/', "")?.let {
                    if (it.isEmpty()) it else "$it/"
                }.orEmpty(),
                open = if (folds) open else null,
                onTap = {
                    when {
                        !folds -> actions.onReview(inProject)
                        open -> opened = opened - file.path
                        else -> opened = opened + file.path
                    }
                },
                onOpen = { actions.onOpenPath(file.path) }
            )
            if (open) {
                Column(
                    Modifier.fillMaxWidth().padding(bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    file.edits.forEach { edit ->
                        key(edit.id) { ConversationChangedFileEdit(edit, file.path, actions) }
                    }
                    LinkButton(
                        text = stringResource(R.string.conversation_open_diff),
                        onClick = { actions.onReview(inProject) },
                        textStyle = LpmTheme.typography.footnote.copy(
                            fontWeight = FontWeight.SemiBold
                        )
                    )
                }
            }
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

/** [open]: whether what changed shows under the row, or null when the row opens the review. */
@Composable
private fun FileRow(
    file: ConversationChanges.File,
    folder: String,
    open: Boolean?,
    onTap: () -> Unit,
    onOpen: () -> Unit
) {
    val colors = LpmTheme.colors
    val hint = stringResource(
        when (open) {
            null -> R.string.conversation_opens_changes
            true -> R.string.conversation_hides_changes
            false -> R.string.conversation_shows_changes
        }
    )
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
                .clickableNoIndication(onTap)
                .clearAndSetSemantics {
                    contentDescription = listOfNotNull(
                        folder + file.name,
                        new.takeIf { file.created },
                        counts
                    ).joinToString(", ")
                    role = Role.Button
                    onClick(hint) {
                        onTap()
                        true
                    }
                },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (open != null) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_chevron_right),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(12.dp).rotate(if (open) 90f else 0f)
                )
            }
            // "New" right after the name, which gives way before it.
            Row(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = buildAnnotatedString {
                        withStyle(SpanStyle(color = colors.secondaryLabel)) { append(folder) }
                        append(file.name)
                    },
                    modifier = Modifier.weight(1f, fill = false),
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
