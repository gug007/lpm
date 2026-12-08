package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationStepLine
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.feature.terminal.R

/**
 * A line of the compact chat's run of steps: its step, with the thought that came with it
 * at the end of the line, "24s" beside a brain, which opens to the thought's words under
 * the line when the transcript kept them. The desktop's ConversationThoughtLine.
 */
@Composable
internal fun ConversationThoughtLine(
    line: ConversationStepLine,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    preview: String? = null
) {
    val thought = line.thought?.tool
    var open by rememberSaveable(line.thought?.id) { mutableStateOf(false) }
    StepOpen(open)
    Column(modifier) {
        ConversationStepEntry(
            line.step,
            live,
            actions,
            preview = preview,
            aside = thought?.let { { ThoughtTime(it, open) { open = !open } } }
        )
        if (open && thought != null && thought.thinking.isNotEmpty()) {
            // As far below the line, and above what follows, as a thought's own words sit.
            ConversationThinking(thought.thinking, Modifier.padding(top = 5.dp, bottom = 3.dp))
        }
    }
}

/** A thought at the end of its step's line: a brain, and how long it took. */
@Composable
private fun ThoughtTime(tool: ConversationTool, open: Boolean, onToggle: () -> Unit) {
    val colors = LpmTheme.colors
    val time = ConversationStepLine.thoughtTime(tool.verb)
    val opens = tool.thinking.isNotEmpty()
    val said = if (opens) {
        stringResource(
            if (open) R.string.conversation_hide_thinking else R.string.conversation_show_thinking,
            tool.verb
        )
    } else {
        tool.verb
    }
    val state = stringResource(
        if (open) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    val toggles = if (opens) {
        Modifier.clickable(
            interactionSource = null,
            indication = null,
            role = Role.Button,
            onClick = onToggle
        )
    } else {
        Modifier
    }
    Row(
        toggles
            .clearAndSetSemantics {
                contentDescription = said
                if (opens) stateDescription = state
            }
            .widthIn(min = 48.dp)
            .heightIn(min = 24.dp)
            .padding(start = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.End),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_psychology),
            contentDescription = null,
            tint = colors.tertiaryLabel,
            modifier = Modifier.size(12.dp)
        )
        if (time != null) {
            Text(
                text = time,
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
    }
}
