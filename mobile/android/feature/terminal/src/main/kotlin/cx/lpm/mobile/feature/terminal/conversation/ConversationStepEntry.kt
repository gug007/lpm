package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.model.ConversationStep

/**
 * One line of a run of steps: a call, a thought, or a run of lookups, commands or edits
 * as one. [aside] goes at the end of the line; a thought's own line has none.
 */
@Composable
internal fun ConversationStepEntry(
    step: ConversationStep,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    preview: String? = null,
    aside: (@Composable () -> Unit)? = null
) {
    when (step) {
        is ConversationStep.Call -> if (step.tool.isThought) {
            ConversationThoughtRow(step.tool, modifier)
        } else {
            ConversationToolRow(
                step.item,
                step.tool,
                live,
                actions,
                modifier,
                previews = step.item.id == preview,
                aside = aside
            )
        }

        is ConversationStep.Lookups, is ConversationStep.Commands ->
            ConversationCalls(step, live, actions, modifier, aside)

        is ConversationStep.Edits -> ConversationEdits(step.items, live, actions, modifier, aside)
    }
}
