package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationMedia

/**
 * What the agent said, its words selectable a range at a time and the files it names
 * opening. What lpm made for it shows large under the words, other pictures it names
 * small after that ([media], loaded through [actions]). A turn's [reply] keeps its actions under
 * it, and with [reading] marks the sentence and word it's read aloud at.
 */
@Composable
internal fun ConversationAnswer(
    text: String,
    links: ConversationFileLinks,
    onOpenPath: (String) -> Unit,
    onCompose: (String) -> Unit,
    modifier: Modifier = Modifier,
    media: ConversationMedia.Placed = ConversationMedia.Placed(emptyList(), emptyList()),
    actions: ConversationActions = ConversationActions(),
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
        if (media.made.isNotEmpty()) {
            ConversationMediaMade(media.made, actions, Modifier.padding(top = 8.dp))
        }
        if (media.named.isNotEmpty()) {
            ConversationMediaShots(media.named, actions, Modifier.padding(top = 8.dp))
        }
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
