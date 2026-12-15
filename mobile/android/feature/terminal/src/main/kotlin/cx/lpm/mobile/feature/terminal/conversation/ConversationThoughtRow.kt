package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool

/**
 * What the agent thought before it acted, quieter than its steps: "Thought for 31s" and
 * the thought's first sentence, opening to the words when the transcript kept them. The
 * desktop's ConversationThought.
 */
@Composable
internal fun ConversationThoughtRow(
    tool: ConversationTool,
    modifier: Modifier = Modifier,
    nested: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val gist = remember(tool.thinking) { thoughtGist(tool.thinking) }
    StepBox(nested = nested, failed = false, modifier = modifier) {
        if (tool.thinking.isEmpty()) {
            Row(
                Modifier.heightIn(min = 24.dp),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ThoughtMark()
                ThoughtWords(tool.verb, gist)
            }
        } else {
            StepLine(
                expanded = expanded,
                spoken = listOfNotNull(tool.verb, gist).joinToString(", "),
                onClick = { expanded = !expanded },
                onLongClick = null,
                mark = { ThoughtMark() }
            ) { ThoughtWords(tool.verb, gist) }
            if (expanded) ConversationThinking(tool.thinking)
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

/** "Thought for 31s", then "· " and the thought's [gist], which gives way first. */
@Composable
private fun RowScope.ThoughtWords(verb: String, gist: String?) {
    val colors = LpmTheme.colors
    // A gist gives way first, so the time is measured ahead of it.
    Text(
        text = verb,
        modifier = if (gist == null) Modifier.weight(1f, fill = false) else Modifier,
        style = LpmTheme.typography.subheadline,
        color = colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
    if (gist != null) {
        Text(
            text = buildAnnotatedString {
                withStyle(SpanStyle(color = colors.tertiaryLabel)) { append("· ") }
                append(gist)
            },
            modifier = Modifier.weight(1f, fill = false),
            style = LpmTheme.typography.subheadline,
            color = if (LocalStepLines.current) colors.secondaryLabel else colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
