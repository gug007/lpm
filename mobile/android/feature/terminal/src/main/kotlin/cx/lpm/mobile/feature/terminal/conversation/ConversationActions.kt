package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Stable
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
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
    /** Puts text in the tab's composer: a quote to answer, a prompt to send again. */
    val onCompose: (String) -> Unit = {},
    val onShowTerminal: () -> Unit = {},
    /** Continue the session in a new tab, or a copy of the project; null where it can't fork. */
    val onFork: (() -> Unit)? = null,
    val onForkCopy: (() -> Unit)? = null,
    val onPick: (AgentDialogOption) -> Unit = {},
    /** The files the steps touched, for the names answers give them. */
    val links: ConversationFileLinks = ConversationFileLinks(emptyList()),
    /** The Mac sends prompts' images, so they show rather than a count. */
    val showsImages: Boolean = false,
    /** A prompt's image [index], as fetched so far. */
    val image: (item: String, index: Int) -> ConversationImage? = { _, _ -> null },
    val onLoadImage: (item: String, index: Int) -> Unit = { _, _ -> }
)
