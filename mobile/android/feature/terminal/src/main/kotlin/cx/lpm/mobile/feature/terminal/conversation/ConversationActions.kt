package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationImage
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationLimitMove
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.MediaFile
import cx.lpm.mobile.core.model.ReplyFooter
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPicture

/** What a conversation's rows do beyond showing themselves. */
@Stable
internal class ConversationActions(
    val onLoadEarlier: () -> Unit = {},
    val onLoadDetail: (ConversationItem) -> Unit = {},
    val detail: (ConversationItem) -> ConversationDetail? = { null },
    /** All of a call's parts, however long; with `show`, its line draws them too. */
    val onLoadWhole: suspend (
        item: ConversationItem,
        show: Boolean
    ) -> List<ConversationPart>? = { _, _ -> null },
    /** A step's command couldn't be read to copy. */
    val onCommandUnread: () -> Unit = {},
    val onOpenPath: (String) -> Unit = {},
    /** Opens the project's review at a file, by its path in the project; null for every change. */
    val onReview: (String?) -> Unit = {},
    /** The path git knows a file a turn changed by, from the agent's path to it. */
    val projectPath: (String) -> String? = { null },
    /** Puts text in the tab's composer: a quote to answer, a prompt to send again. */
    val onCompose: (String) -> Unit = {},
    /** Puts a prompt back in the composer to send again, by its words, entry and picture count. */
    val onEditPrompt: (
        text: String,
        item: String,
        images: Int
    ) -> Unit = { text, _, _ -> onCompose(text) },
    /** Focuses the tab's composer: told no, the agent waits to hear what to do instead. */
    val onFocusComposer: () -> Unit = {},
    val onShowTerminal: () -> Unit = {},
    /** Tells Claude, which waits out a plan's limit, not to go on by itself. */
    val onDontContinue: () -> Unit = {},
    /** Sends a prompt to the tab's agent; false when it couldn't go. */
    val onSend: (String) -> Boolean = { false },
    /** Closes what the agent has open in its terminal first. */
    val onCloseAndSend: (String) -> Boolean = { false },
    /** The agent, as a notice names it; null before it's known. */
    val agent: String? = null,
    /** Asks to go back to before a prompt; null unless Claude Code is between turns. */
    val onRewind: ((ConversationItem) -> Unit)? = null,
    /** The rest of a prompt too long for the list, as read so far; null for any other. */
    val cut: (ConversationItem) -> CutPrompt? = { null },
    /**
     * Undoes a finished turn from the files lpm saved before it, or while `held`, the agent
     * at work, says to wait; null where the Mac can't.
     */
    val onUndoTurn: ((undo: TurnUndo, held: Boolean) -> Unit)? = null,
    /** The tab's undo is asking the Mac what it would do. */
    val undoChecking: () -> Boolean = { false },
    /** Undoes what a turn did to one of its files; null where the Mac can't. */
    val onUndoFile: ((undo: TurnUndo, file: UndoTarget.File, held: Boolean) -> Unit)? = null,
    /**
     * Continue the session up to the end of an entry's turn, by its id, in a new tab or
     * a copy of the project; null where it can't fork there.
     */
    val onFork: ((String) -> Unit)? = null,
    val onForkCopy: ((String) -> Unit)? = null,
    /** Asks about words of an entry, by its id, in a fork; null for an agent that can't fork. */
    val onAskAside: ((at: String, words: String) -> Unit)? = null,
    /** Keeps words of an answer as a to-do of the project; null on a Mac without them. */
    val onTodo: ((words: String) -> Unit)? = null,
    /** Opens a new terminal with a shell block's commands typed; null where the Mac can't. */
    val onRunCommand: ((String) -> Unit)? = null,
    /**
     * Answers with an option; `adding`, a pick-many question's own choice, written and not
     * added yet, goes with its Submit.
     */
    val onPick: (AgentDialogOption, adding: AskWords?) -> Unit = { _, _ -> },
    /**
     * Moves a dialog's text box to the tab's message box, to write its answer there; null,
     * or false when no box is there to take it, keeps the field in the card.
     */
    val onAnswerInComposer: ((AgentDialogOption) -> Boolean)? = null,
    /** An answer written in a dialog's text box, and whether it goes with a yes. */
    val onWrite: (
        option: AgentDialogOption,
        text: String,
        approve: Boolean
    ) -> Unit = { _, _, _ -> },
    /** A question form's tab, step, move, note or cancel. */
    val onForm: (AgentFormAction) -> Unit = {},
    /** An MCP server's form filled in or sent, after the words written before it (`first`). */
    val onMcpForm: (action: McpFormAction, first: McpFormAction?) -> Unit = { _, _ -> },
    /** The files the steps touched, for the names answers give them. */
    val links: ConversationFileLinks = ConversationFileLinks(emptyList()),
    /** The Mac sends prompts' images, so they show rather than a count. */
    val showsImages: Boolean = false,
    /** A prompt's image [index], as fetched so far. */
    val image: (item: String, index: Int) -> ConversationImage? = { _, _ -> null },
    val onLoadImage: (item: String, index: Int) -> Unit = { _, _ -> },
    /** A picture an answer names, or a video's still, as fetched so far. */
    val picture: (file: MediaFile) -> ConversationMediaPicture? = { null },
    val onLoadPicture: (file: MediaFile) -> Unit = {},
    /** Reads a reply aloud, by its row's id; null where the app doesn't. */
    val reading: (@Composable (row: String, markdown: String) -> MessageReading)? = null,
    /** The tab's agent, such as "claude" or "codex", as its replies name their model. */
    val provider: String = "claude",
    /** The Mac's agents, for Codex's models and every agent's levels by name. */
    val agentOptions: List<AgentOption>? = null,
    /** Which buttons and details replies show under them, on every conversation. */
    val replyFooter: () -> ReplyFooter = { ReplyFooter() },
    val onReplyFooter: (ReplyFooter) -> Unit = {},
    /** The context card came up: it reads the plan's limits when nothing has yet. */
    val onContextCard: () -> Unit = {},
    /** Where a usage limit's error card can carry the conversation; null when the tab can't move. */
    val limitMove: () -> ConversationLimitMove? = { null },
    /** Continues the conversation on another account; false when nothing was sent. */
    val onMoveAccount: (ConversationLimitMove.Offer) -> Boolean = { false },
    /** Why the tab stopped, as the Mac lists it: when it could go on by itself. */
    val limitStop: () -> LimitStop? = { null },
    val onContinueAtReset: () -> Unit = {},
    val onCancelContinue: (LimitStop.Continues) -> Unit = {},
    /** What holds the agent up now, when its screen says. */
    val heldUp: () -> ConversationHeld? = { null },
    /** An error card read as a usage limit: it reads the accounts it offers when nothing has yet. */
    val onLimitCard: () -> Unit = {},
    /** The Mac's accounts to continue the tab's conversation on, for the error card's Other Account. */
    val accountChoices: (@Composable ColumnScope.(TerminalInfo) -> Unit)? = null,
    /** The reply the lines quoted in entry `prompt` came from. */
    val quoteSource: (quote: String, prompt: String) -> ConversationQuoteSource? = { _, _ -> null },
    /** Brings an entry into view. */
    val onShowItem: ((String) -> Unit)? = null,
    /** Puts away a prompt that didn't reach the agent, by its id. */
    val onDismissSending: (String) -> Unit = {},
    /** Takes a prompt Claude hasn't read back into the composer; null where the Mac can't. */
    val onTakeBack: ((PendingPrompt) -> Unit)? = null,
    /** One of the tab's prompts is on its way back. */
    val takingBack: () -> Boolean = { false },
    /** The question the agent waits on, for the plan's own page to answer. */
    val ask: () -> AgentAsk? = { null },
    /** The question card asks about this step now, by its entry; null once it's answered. */
    val onAsked: (step: String?) -> Unit = {},
    /** The question card is no longer drawn. */
    val onAskGone: () -> Unit = {},
    /**
     * Shows the own chat of the agent a call sent off, by the call's id; null where the
     * Mac can't read it.
     */
    val onOpenAgent: ((String) -> Unit)? = null,
    /** Marks the session's agent read, or unread again. */
    val onMarkRead: (read: Boolean) -> Unit = {},
    /** Puts another of the project's tabs on screen, by its terminal id; null where it can't. */
    val onOpenTab: ((String) -> Unit)? = null,
    /** What a chat with nothing in it yet can start from; null for none. */
    val start: (@Composable (Modifier) -> Unit)? = null
) {
    /** What the pictures and videos answers name do. */
    val media = ConversationMediaActions(picture, onLoadPicture, onOpenPath)

    /** What a prompt's body does with what it names; [prompt] is its entry. */
    fun promptLinks(prompt: String?): ConversationPromptLinks = ConversationPromptLinks(
        files = links,
        onOpenPath = onOpenPath,
        quoteSource = prompt?.let { id -> { quote: String -> quoteSource(quote, id) } },
        onShowItem = onShowItem
    )
}
