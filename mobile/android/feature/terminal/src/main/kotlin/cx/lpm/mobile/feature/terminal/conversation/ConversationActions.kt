package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationItem

/** What a conversation's rows do beyond showing themselves. */
@Stable
internal class ConversationActions(
    val onLoadEarlier: () -> Unit = {},
    val onLoadDetail: (ConversationItem) -> Unit = {},
    val detail: (ConversationItem) -> ConversationDetail? = { null },
    val onOpenPath: (String) -> Unit = {},
    /** Opens the project's review at a file, by its path in the project; null for every change. */
    val onReview: (String?) -> Unit = {},
    /** The path git knows a file a turn changed by, from the agent's path to it. */
    val projectPath: (String) -> String? = { null },
    /** Puts text in the tab's composer: a quote to answer, a prompt to send again. */
    val onCompose: (String) -> Unit = {},
    /** Focuses the tab's composer: told no, the agent waits to hear what to do instead. */
    val onFocusComposer: () -> Unit = {},
    val onShowTerminal: () -> Unit = {},
    /** Sends a prompt to the tab's agent; false when it couldn't go. */
    val onSend: (String) -> Boolean = { false },
    /** The agent, as a notice names it; null before it's known. */
    val agent: String? = null,
    /** Asks to go back to before a prompt; null unless Claude Code is between turns. */
    val onRewind: ((ConversationItem) -> Unit)? = null,
    /** Continue the session in a new tab, or a copy of the project; null where it can't fork. */
    val onFork: (() -> Unit)? = null,
    val onForkCopy: (() -> Unit)? = null,
    /** Opens a new terminal with a shell block's commands typed; null where the Mac can't. */
    val onRunCommand: ((String) -> Unit)? = null,
    val onPick: (AgentDialogOption) -> Unit = {},
    /** The files the steps touched, for the names answers give them. */
    val links: ConversationFileLinks = ConversationFileLinks(emptyList()),
    /** The Mac sends prompts' images, so they show rather than a count. */
    val showsImages: Boolean = false,
    /** A prompt's image [index], as fetched so far. */
    val image: (item: String, index: Int) -> ConversationImage? = { _, _ -> null },
    val onLoadImage: (item: String, index: Int) -> Unit = { _, _ -> },
    /** A picture an answer names, or a video's still, by its path on the Mac, as fetched so far. */
    val picture: (path: String) -> ConversationMediaPicture? = { null },
    val onLoadPicture: (path: String) -> Unit = {},
    /** Reads a reply aloud, by its row's id; null where the app doesn't. */
    val reading: (@Composable (row: String, markdown: String) -> MessageReading)? = null
)
