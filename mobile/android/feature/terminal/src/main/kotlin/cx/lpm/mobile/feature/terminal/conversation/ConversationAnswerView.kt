package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.ConversationFileLinks

/**
 * What the agent said, its words selectable a range at a time and the files it names
 * opening. A turn's [reply] keeps its actions under it, and with [reading] marks the
 * sentence and word it's read aloud at.
 */
@Composable
internal fun ConversationAnswer(
    text: String,
    links: ConversationFileLinks,
    onOpenPath: (String) -> Unit,
    onCompose: (String) -> Unit,
    modifier: Modifier = Modifier,
    reply: Boolean = false,
    onFork: (() -> Unit)? = null,
    onForkCopy: (() -> Unit)? = null,
    onRunCommand: ((String) -> Unit)? = null,
    reading: MessageReading? = null
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        MarkdownText(
            text = text,
            spanLink = links::path,
            onSpanLink = onOpenPath,
            run = onRunCommand,
            spoken = reading?.mark
        )
        if (reply) {
            ConversationAnswerActions(
                text,
                onCompose,
                reading = reading?.reading == true,
                onRead = reading?.toggle,
                onFork = onFork,
                onForkCopy = onForkCopy
            )
        }
    }
}
