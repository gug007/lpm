package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationStepJoins
import cx.lpm.mobile.core.model.edits
import cx.lpm.mobile.core.model.work

/** How many steps and thoughts of a run are open. */
internal class OpenSteps {
    var count = 0
}

internal val LocalOpenSteps = staticCompositionLocalOf<OpenSteps?> { null }

/** Counts a step or a thought among its run's open ones while it's [open]. */
@Composable
internal fun StepOpen(open: Boolean) {
    val steps = LocalOpenSteps.current
    if (open && steps != null) {
        DisposableEffect(steps) {
            steps.count++
            onDispose { steps.count-- }
        }
    }
}

/**
 * A run of steps in the conversation's list: its card, or one line for what it came to
 * once the agent has written past it in the turn it's on. A run with a step the reader has
 * open by then stays as it is, rather than shut on what they read.
 */
@Composable
internal fun ConversationStepsRow(
    row: ConversationRow.Steps,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    preview: String? = null,
    joins: ConversationStepJoins? = null
) {
    val open = remember { OpenSteps() }
    val folds = remember(row.over) { row.over && open.count == 0 }
    if (folds) {
        ConversationWorkRow(
            id = row.id,
            work = remember(row.steps) { row.work },
            live = live,
            actions = actions,
            modifier = modifier,
            edits = remember(row.steps) { row.edits }
        )
    } else {
        CompositionLocalProvider(LocalOpenSteps provides open) {
            ConversationStepsCard(row, live, actions, modifier, preview, joins)
        }
    }
}
