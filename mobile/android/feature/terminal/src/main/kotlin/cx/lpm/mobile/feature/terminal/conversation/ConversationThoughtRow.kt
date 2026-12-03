package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool

/**
 * What the agent thought before it acted, quieter than its steps: "Thought for 31s",
 * opening to the words when the transcript kept them. The desktop's
 * ConversationThought.
 */
@Composable
internal fun ConversationThoughtRow(
    tool: ConversationTool,
    modifier: Modifier = Modifier,
    nested: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    StepBox(nested = nested, failed = false, modifier = modifier) {
        if (tool.thinking.isEmpty()) {
            Row(
                Modifier.heightIn(min = 24.dp),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ThoughtMark()
                ThoughtWords(tool.verb)
            }
        } else {
            StepLine(
                expanded = expanded,
                spoken = tool.verb,
                onClick = { expanded = !expanded },
                onLongClick = null,
                mark = { ThoughtMark() }
            ) { ThoughtWords(tool.verb) }
            if (expanded) {
                Row(Modifier.height(IntrinsicSize.Min).padding(start = 2.dp)) {
                    Box(
                        Modifier
                            .width(2.dp)
                            .fillMaxHeight()
                            .background(LpmTheme.colors.label.copy(alpha = 0.12f))
                    )
                    MarkdownText(tool.thinking, Modifier.padding(start = 10.dp).alpha(0.72f))
                }
            }
        }
    }
}

/** As wide as a step's dot, so the words line up with theirs. */
@Composable
private fun ThoughtMark() {
    Box(Modifier.width(7.dp), contentAlignment = Alignment.Center) {
        Icon(
            painterResource(DesignR.drawable.ic_psychology),
            contentDescription = null,
            tint = LpmTheme.colors.tertiaryLabel,
            modifier = Modifier.requiredSize(12.dp)
        )
    }
}

@Composable
private fun RowScope.ThoughtWords(verb: String) {
    Text(
        text = verb,
        modifier = Modifier.weight(1f, fill = false),
        style = LpmTheme.typography.subheadline,
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}
