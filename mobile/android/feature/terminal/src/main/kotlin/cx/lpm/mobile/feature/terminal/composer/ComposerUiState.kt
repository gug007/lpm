package cx.lpm.mobile.feature.terminal.composer

import androidx.annotation.StringRes
import cx.lpm.mobile.core.data.conversation.StayedQueued
import cx.lpm.mobile.core.data.dictation.DictationFailure
import cx.lpm.mobile.core.data.dictation.DictationState
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.model.ComposerAction
import cx.lpm.mobile.core.model.OpenAgent
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SlashCommand
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.clears

/**
 * What a composer writes to: a terminal, or — without [terminalTools] — a reply
 * box with its own destination (an automation run's follow-up), keyed by
 * [termId] all the same.
 */
data class ComposerTarget(
    val termId: String,
    val project: String,
    val label: String,
    val session: SessionKey,
    val terminalTools: Boolean = true
)

/** The agent CLI running in [target]'s terminal, "" when none is known. */
internal fun TerminalsState?.cli(target: ComposerTarget): String = terminal(target)?.cli.orEmpty()

internal fun TerminalsState?.terminal(target: ComposerTarget): TerminalInfo? =
    this?.terminals?.get(target.project)?.firstOrNull { it.id == target.termId }

/** The commands the agent in [target]'s terminal lists. */
internal fun TerminalsState?.slashRows(target: ComposerTarget): List<SlashCommand> =
    this?.slashCommands?.get(target.termId).orEmpty()

data class ComposerUiState(
    val composer: ComposerState = ComposerState(),
    /** The terminal's own tools: special keys, slash commands, its output as context, memory, duplicates. */
    val terminalTools: Boolean = true,
    val slashMatches: List<SlashCommand> = emptyList(),
    val slashArgumentHint: String? = null,
    /**
     * The user's lpm commands run here (an agent terminal on a Mac that keeps them): the
     * `/` menu ends with "Manage commands" and "+" offers "Save as command".
     */
    val lpmCommands: Boolean = false,
    val commandNotice: CommandNotice? = null,
    /** Why a picked issue couldn't go in the prompt. */
    val issueError: String? = null,
    /** Why the Mac wouldn't queue a prompt, which is back in the field. */
    val queueError: String? = null,
    /** The tab's queued prompts, and whether a prompt sent now joins them. */
    val queue: ComposerQueueState = ComposerQueueState(),
    /** The link's round trip while it's slow and the composer hasn't said so yet. */
    val slowLinkMs: Int? = null,
    /** What the machine is ("Mac", "PC", "Linux host"), for a warning that names it. */
    val noun: String = "Mac",
    /** An "@fragment" is being typed, so the mention menu shows (its Context rows at least). */
    val mentionActive: Boolean = false,
    val mentions: MentionResults = MentionResults(),
    /** Session memory lives on the Mac running the agent, so an SSH project has none here. */
    val memoryAvailable: Boolean = false,
    /** The AI CLI the terminal runs, deciding how a memory invocation is written. */
    val terminalCli: String = "",
    val composerActions: List<ComposerAction> = emptyList(),
    val variantCounts: Map<String, Int> = emptyMap(),
    /** What the composer's toast says about a send or a saved draft. */
    @param:StringRes val sendWarning: Int? = null,
    /** The app's recorder, and this composer's name for it. */
    val dictation: DictationState = DictationState(),
    val dictationOwner: String = "",
    /** A History pick went after the draft: the toast offers the draft back. */
    val restore: ComposerRestore? = null,
    /** Answers other than text the terminal's agent can make, and the one picked. */
    val answer: ComposerAnswer = ComposerAnswer(),
    /** What an empty field can ask a video about; read only while the field is empty. */
    val videoSubjects: VideoSubjects = VideoSubjects(),
    /** The agent's question the field writes an answer for, in place of a prompt. */
    val ask: ComposerAsk? = null,
    /** The yes or no a message sent waits to go with, for the reader to say which. */
    val askChoice: AskChoice? = null,
    /** Why the last answer written here didn't go. */
    val askProblem: AskAnswerProblem? = null,
    /** Why a message asked back from the agent's queue stayed in it. */
    val stayed: StayedQueued? = null,
    /** The agent asks before it starts: Return would pick its highlighted answer. */
    val asksBeforeStart: Boolean = false,
    /** The agent whose own chat shows over the tab's, while the chat does. */
    val openAgent: OpenAgent? = null,
    /** Control Return has the terminal's agent take what waits at once. */
    val sendsNow: Boolean = false,
    /** The key bar's ctrl holds for this terminal's next key. */
    val ctrlHeld: Boolean = false
) {
    /**
     * What the next prompt asks the agent for instead of a text answer; nothing while the
     * field answers the agent's question.
     */
    val answerKind: AnswerKind? get() = answer.kind.takeIf { ask == null }

    /** The name of the open agent Claude passes a message on to. No other agent does. */
    val forwardTo: String?
        get() = openAgent?.takeIf { it.working && terminalCli == "claude" }?.name

    /** Sent empty, the field takes back the own choice it added to the question. */
    private val clearsChoice: Boolean get() = ask?.target?.option?.clears == true

    val hasText: Boolean get() = composer.text.isNotBlank()

    val takeActive: Boolean get() = dictation.isActive(dictationOwner)
    val takeFailure: DictationFailure? get() = dictation.failure(dictationOwner)

    /** The recorder or its notice is showing in this composer. */
    val stripShown: Boolean get() = takeActive || takeFailure != null

    /**
     * Video on with nothing typed: Send asks for a recap, and its menu lists what else
     * a video can be about, as on desktop.
     */
    val videoIdle: Boolean
        get() = answerKind == AnswerKind.Video && composer.sendState == SendState.Empty &&
            !composer.transforming && !stripShown

    /**
     * With nothing to send, the mic is the composer's main button, as on desktop.
     * Keyed off an empty draft, not a disabled Send: Send is also disabled during an
     * upload, when it has to stay.
     */
    fun micInSendSeat(enabled: Boolean): Boolean =
        enabled && composer.sendState == SendState.Empty && !composer.transforming &&
            !videoIdle && !clearsChoice

    /** Nothing to send while the agent works: Stop has the seat, as on desktop. */
    fun stopInSendSeat(enabled: Boolean): Boolean =
        enabled && composer.sendState == SendState.Empty && !videoIdle && !clearsChoice

    /**
     * With something typed Stop keeps a small seat beside Send while the agent works: what's
     * being written may be why it should stop.
     */
    fun stopBesideSend(enabled: Boolean): Boolean =
        enabled && !stripShown && !stopInSendSeat(enabled = true)

    fun micBesideSend(enabled: Boolean): Boolean =
        enabled && !stripShown && !micInSendSeat(enabled = true)

    val canSend: Boolean
        get() = when (composer.sendState) {
            is SendState.Ready, is SendState.DroppedFailures -> !composer.transforming
            SendState.Empty -> videoIdle || (clearsChoice && !composer.transforming)
            SendState.Pending -> false
        }

    /** Save as draft and the duplicates run are worth offering only with text to act on. */
    val sendMenuUseful: Boolean get() = hasText && !composer.transforming

    val canRewrite: Boolean get() = hasText && !composer.transforming

    /**
     * [text], sent now, runs as a shell command: the terminal's agent takes a message
     * that starts with "!" as one, unless the next prompt asks for another answer or the
     * field answers the agent's question.
     */
    fun runsAsShell(text: CharSequence): Boolean = terminalTools && answerKind == null &&
        ask == null && !composer.transforming && ComposerShell.runsAsShell(terminalCli, text)

    /** A terminal always offers its own output; a reply box only shows actual matches. */
    val showsMentionMenu: Boolean get() = mentionActive && (terminalTools || !mentions.isEmpty)

    fun variants(key: String): Int = variantCounts[key] ?: 1
}

/** A prompt's text before a change a toast offers to undo. */
data class ComposerRestore(val tab: String, val text: String)

/** The tab strip's summary of each tab; the active tab's preview stays blank while it's typed into. */
data class TabStripItem(val id: String, val preview: String, val attachmentCount: Int)

internal val ComposerState.tabStripItems: List<TabStripItem>
    get() = tabs.mapIndexed { index, tab ->
        TabStripItem(
            id = tab.id,
            preview = if (index == activeIndex) "" else tab.preview,
            attachmentCount = tab.attachments.size
        )
    }
