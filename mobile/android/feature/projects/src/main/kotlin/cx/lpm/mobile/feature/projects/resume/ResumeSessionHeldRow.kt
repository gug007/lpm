package cx.lpm.mobile.feature.projects.resume

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PastAnswer
import cx.lpm.mobile.core.ui.resume.ResumeRow
import cx.lpm.mobile.core.ui.resume.ResumeSessionRow
import cx.lpm.mobile.feature.projects.R

/**
 * A past session whose long press opens a menu over where it stopped (iOS
 * `resumeSessionMenu`). [onPeek] asks for that; null when the Mac can't tell.
 */
@Composable
internal fun ResumeSessionHeldRow(
    row: ResumeRow,
    answer: PastAnswer?,
    onOpen: () -> Unit,
    onPeek: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    var held by remember { mutableStateOf(false) }
    val inTab = row.session.openIn != null
    Box(modifier) {
        ResumeSessionRow(
            row = row,
            onOpen = onOpen,
            onHold = onPeek?.let {
                {
                    held = true
                    it()
                }
            }
        )
        ContextMenu(expanded = held, onDismissRequest = { held = false }) {
            LastAnswer(answer)
            ContextMenuDivider()
            ContextMenuItem(
                title = stringResource(
                    if (inTab) R.string.resume_go_to_tab else R.string.resume_open
                ),
                onClick = onOpen,
                icon = painterResource(
                    if (inTab) DesignR.drawable.ic_arrow_forward else DesignR.drawable.ic_replay
                )
            )
        }
    }
}

/** As tall before the answer is in, so the menu doesn't grow under a finger. */
@Composable
private fun LastAnswer(answer: PastAnswer?) {
    val colors = LpmTheme.colors
    Column(
        verticalArrangement = Arrangement.spacedBy(3.dp),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
        Text(
            text = stringResource(R.string.resume_last_answer),
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel
        )
        Text(
            text = when (answer) {
                null -> ""
                is PastAnswer.Said -> answer.text
                PastAnswer.None -> stringResource(R.string.resume_no_answer)
                PastAnswer.Unreadable -> stringResource(R.string.resume_answer_unreadable)
                PastAnswer.TimedOut -> stringResource(R.string.resume_answer_late)
            },
            style = LpmTheme.typography.subheadline,
            color = if (answer is PastAnswer.Said) colors.label else colors.secondaryLabel,
            minLines = ANSWER_LINES,
            maxLines = ANSWER_LINES,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private const val ANSWER_LINES = 5
