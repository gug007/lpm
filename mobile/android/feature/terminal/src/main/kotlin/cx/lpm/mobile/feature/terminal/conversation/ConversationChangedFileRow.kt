package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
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
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

/**
 * One file a turn changed: its folder before its name, what the turn did to it, undoing that
 * alone ([undo]), and the file itself. [open]: whether what changed shows under the row, or
 * null when the row opens the review.
 */
@Composable
internal fun ConversationChangedFileRow(
    file: ConversationChanges.File,
    folder: String,
    open: Boolean?,
    onTap: () -> Unit,
    onOpen: () -> Unit,
    undo: (@Composable () -> Unit)? = null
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
    val undone = stringResource(R.string.undo_files_undone)
    val made = file.created && !file.undone
    val toggle = rememberReaderToggle()
    val tap = {
        if (open != null) toggle(opens = !open)
        onTap()
    }
    Row(
        toggle.place.fillMaxWidth().heightIn(min = 40.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier
                .weight(1f)
                .heightIn(min = 40.dp)
                .clickableNoIndication(tap)
                .clearAndSetSemantics {
                    contentDescription = listOfNotNull(
                        folder + file.name,
                        new.takeIf { made },
                        counts,
                        undone.takeIf { file.undone }
                    ).joinToString(", ")
                    role = Role.Button
                    onClick(hint) {
                        tap()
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
                if (made) {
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
            DiffStat(
                file.added,
                file.removed,
                modifier = Modifier.alpha(if (file.undone) UNDONE_ALPHA else 1f)
            )
            if (file.undone) {
                Text(
                    text = undone,
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
        }
        Row {
            undo?.invoke()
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
}

private const val UNDONE_ALPHA = 0.5f
