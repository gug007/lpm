package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.projects.SessionReadMark
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.ConversationReplyMeta
import cx.lpm.mobile.core.model.PinnableMessage
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.ui.media.ConversationMediaMade
import cx.lpm.mobile.core.ui.media.ConversationMediaShots
import cx.lpm.mobile.core.ui.rememberClockTime

/**
 * What the agent said, its words selectable a range at a time and the files it names
 * opening. What lpm made for it shows large under the words, other pictures it names
 * small after that ([media], loaded through [actions]). Its callouts show as such. A turn's
 * [reply] keeps its actions under it, with [meta], what the turn ran on and took, beside
 * them where the row has room and else under them, both as the reply footer chooses, and
 * the files it changed under them while [filesOpen] ([onFiles] toggles it); each next step
 * it ends on offers to be asked for in the composer. With [reading] it marks the sentence
 * and word it's read aloud at, keeps it in view, and reads on from a sentence tapped. A
 * fork from it ends with the turn of the entry [at].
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
    at: String? = null,
    onRunCommand: ((String) -> Unit)? = null,
    reading: MessageReading? = null,
    meta: ConversationReplyMeta? = null,
    filesOpen: Boolean = false,
    onFiles: () -> Unit = {},
    /** The agent is at work, so the turn's undo waits. */
    undoHeld: Boolean = false,
    /** On the reply the session ends on: marking it read, at the end of its line. */
    readMark: SessionReadMark? = null,
    /** What pinning it keeps; null where it can't be. */
    pin: PinnableMessage? = null
) = Box(modifier, propagateMinConstraints = true) {
    ConversationPinMark(pin)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        MarkdownText(
            text = text,
            spanLink = links::path,
            onSpanLink = onOpenPath,
            run = onRunCommand,
            spoken = reading?.mark,
            onSpokenTap = reading?.onSpokenTap,
            followSpoken = reading?.follow,
            labels = true,
            ask = if (reply) onCompose else null,
            selectionOffers = selectionOffers(
                onQuote = { onCompose(quoted(it)) },
                onAskAside = at?.let { id ->
                    actions.onAskAside?.let { ask -> { words -> ask(id, words) } }
                },
                onTodo = actions.onTodo
            )
        )
        if (media.made.isNotEmpty()) {
            ConversationMediaMade(media.made, actions.media, Modifier.padding(top = 8.dp))
        }
        if (media.named.isNotEmpty()) {
            ConversationMediaShots(media.named, actions.media, Modifier.padding(top = 8.dp))
        }
        if (reply) {
            val footer = actions.replyFooter()
            val time = rememberClockTime(meta?.at)
            val parts = remember(meta, actions.provider, actions.agentOptions, time) {
                meta?.tagged(actions.provider, actions.agentOptions) { time.orEmpty() }.orEmpty()
            }
            ConversationReplyLine(
                meta = {
                    if (meta != null) {
                        ConversationReplyMetaLine(
                            meta = meta,
                            // The work line over the reply says how long the turn took.
                            parts = parts.filter {
                                footer.shows(it.item) &&
                                    !(it.item == ReplyFooterItem.WORKED && meta.workLine)
                            },
                            details = parts,
                            filesOpen = filesOpen,
                            onFiles = onFiles,
                            undo = meta.undo?.takeIf { actions.onUndoTurn != null }?.let { undo ->
                                { afterFiles ->
                                    ConversationUndoTurnButton(
                                        undo,
                                        actions,
                                        undoHeld,
                                        inline = true,
                                        afterFiles = afterFiles
                                    )
                                }
                            }
                        )
                    }
                },
                mark = readMark?.let { { ConversationReadMark(it, actions.onMarkRead) } }
            ) {
                ConversationAnswerActions(
                    text,
                    onCompose,
                    footer = footer,
                    onFooter = actions.onReplyFooter,
                    samples = remember(parts) { parts.associate { it.item to it.text } },
                    reading = reading?.mode,
                    onRead = reading?.toggle,
                    readMenu = reading?.menu,
                    item = at,
                    onFork = at?.let { id -> actions.onFork?.let { fork -> { fork(id) } } },
                    onForkCopy = at?.let { id -> actions.onForkCopy?.let { fork -> { fork(id) } } },
                    pin = pin
                )
            }
            at?.let { AnswerVideoFigure(it, actions.media, Modifier.padding(top = 4.dp)) }
            val changes = meta?.changes
            if (filesOpen && footer.shows(ReplyFooterItem.FILES) && changes != null) {
                ConversationChangesCard(
                    changes,
                    actions,
                    Modifier.padding(top = 2.dp),
                    undo = meta.undo,
                    held = undoHeld
                )
            }
        }
    }
}
