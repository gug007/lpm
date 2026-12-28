package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.feature.terminal.R

private const val LARGE_TEXT_LINES = 3

/** A failed plain line's tint, rounded, as no card holds the line. */
private val PLAIN_FAILED_SHAPE = RoundedCornerShape(6.dp)

/**
 * Inside a run of steps: its lines draw plain, not as a card's. Cards of their own
 * (subagents, teammates) stay as they are.
 */
internal val LocalStepLines = staticCompositionLocalOf { false }

/**
 * A step's line, tinted red when what it stands for [failed], or a call inside an opened
 * line. In a run of steps a line is plain, out to the words' edge.
 */
@Composable
internal fun StepBox(
    nested: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
    menu: @Composable () -> Unit = {},
    content: @Composable () -> Unit
) {
    val plain = !nested && LocalStepLines.current
    val tint = if (failed && !nested) LpmTheme.colors.red.copy(alpha = 0.06f) else Color.Transparent
    Box(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .background(tint, if (plain) PLAIN_FAILED_SHAPE else RectangleShape)
                .padding(
                    horizontal = if (nested || plain) 0.dp else 10.dp,
                    vertical = when {
                        nested -> 2.dp
                        plain -> 3.dp
                        else -> 7.dp
                    }
                ),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) { content() }
        menu()
    }
}

/**
 * A step's line: its mark, its words, what [trailing] adds at its end, and a chevron that
 * turns as it opens. A [tone] says how it went, and is read out ahead of [spoken]. It
 * opens only when [enabled]. [picked]: the reader opened it, rather than the view of the
 * chat. [aside] goes after the chevron, a control of its own beside
 * the line's.
 */
@Composable
internal fun StepLine(
    expanded: Boolean,
    spoken: String,
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    tone: MarkTone? = null,
    enabled: Boolean = true,
    picked: Boolean = expanded,
    mark: @Composable () -> Unit = { tone?.let { ConversationMark(it) } },
    trailing: @Composable RowScope.() -> Unit = {},
    aside: (@Composable () -> Unit)? = null,
    words: @Composable RowScope.() -> Unit
) {
    val said = tone?.let { "${stringResource(it.word)}, $spoken" } ?: spoken
    StepOpen(picked)
    if (aside == null) {
        StepLineRow(expanded, said, onClick, onLongClick, enabled, mark, trailing, words = words)
    } else {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            StepLineRow(
                expanded,
                said,
                onClick,
                onLongClick,
                enabled,
                mark,
                trailing,
                Modifier.weight(1f),
                words
            )
            aside()
        }
    }
}

/** A step line's own control, as wide as it's let be. */
@Composable
private fun StepLineRow(
    expanded: Boolean,
    said: String,
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    enabled: Boolean,
    mark: @Composable () -> Unit,
    trailing: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    words: @Composable RowScope.() -> Unit
) {
    val state = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    val toggle = rememberReaderToggle()
    Row(
        modifier = modifier
            .then(toggle.place)
            .combinedClickable(
                interactionSource = null,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onLongClick = onLongClick,
                onClick = {
                    toggle(opens = !expanded)
                    onClick()
                }
            )
            .clearAndSetSemantics {
                contentDescription = said
                stateDescription = state
            }
            .fillMaxWidth()
            .heightIn(min = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        mark()
        Row(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) { words() }
        trailing()
        DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
    }
}

/** A step line's words: at the largest text sizes a line is a few letters, so it takes three. */
@Composable
internal fun stepLineLimit(): Int = if (isLargeText()) LARGE_TEXT_LINES else 1
