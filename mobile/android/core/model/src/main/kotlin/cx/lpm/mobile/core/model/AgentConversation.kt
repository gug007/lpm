package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/**
 * One entry of an agent tab's conversation, as the Mac reads it from the transcript
 * the agent keeps (PROTOCOL.md, An agent's conversation). [id] stays the same while
 * the entry changes: a tool call that finishes. [at] is when the agent wrote it, in
 * Unix milliseconds, from Macs that say.
 */
data class ConversationItem(
    val id: String,
    val kind: Kind,
    val at: Long? = null,
    /** On an answer: the pictures and videos it names that are files on the Mac. */
    val media: List<ConversationMedia> = emptyList(),
    /**
     * On an entry that starts a turn: the model that answered it and the tokens its
     * replies used.
     */
    val turn: ConversationTurnStats? = null,
    /** On a prompt lpm typed in: where it came from. */
    val origin: PromptOrigin? = null,
    /**
     * On a prompt: lpm's copy of the files from as its turn started, which undoing the
     * turn names. Null when lpm has none, once the turn is undone, or from older Macs.
     */
    val checkpoint: String? = null,
    /** On a failed request a plan's limit stopped: the agent went on by itself once it reset. */
    val resumed: Boolean = false,
    /** On a prompt too long for the list: its text is only the start, ending in "…". */
    val cut: Boolean = false,
    /** What a cut one that ended inside a block draws as until the rest is read. */
    val closed: String? = null,
    /**
     * On a prompt: the files of its turn undone one by one or with the whole turn, as its
     * edits name them.
     */
    val undoneFiles: List<String> = emptyList(),
    /** The Mac's mark of what it says, from Macs that keep older entries current ([ConversationKept]). */
    val mark: String? = null
) {
    sealed interface Kind {
        data class Prompt(val text: String, val images: Int) : Kind
        data class Text(val text: String) : Kind
        data class Tool(val tool: ConversationTool) : Kind
        data class Notice(
            val text: String,
            val notice: ConversationNoticeKind? = ConversationNoticeKind.of(null, text)
        ) : Kind

        /** What teammates sent, delivered together. */
        data class Teammate(val messages: List<ConversationTeammateMessage>) : Kind
    }

    val tool: ConversationTool? get() = (kind as? Kind.Tool)?.tool
    val isPrompt: Boolean get() = kind is Kind.Prompt

    /**
     * A turn starts at it: what the person asked, what teammates sent, or the notice that
     * work the agent sent to the background is over, which the agent takes up on its own.
     */
    val startsTurn: Boolean
        get() = kind is Kind.Prompt || kind is Kind.Teammate ||
            (kind as? Kind.Notice)?.notice == ConversationNoticeKind.Background
    val prompt: String? get() = (kind as? Kind.Prompt)?.text

    /** Whether it's the prompt that said [sent]. */
    fun says(sent: String): Boolean {
        val shown = prompt?.trim() ?: return false
        return if (cut) {
            sentWords(sent).startsWith(sentWords(shown.dropLast(1)))
        } else {
            sentWords(sent) == sentWords(shown)
        }
    }

    companion object {
        fun parse(o: JsonObject): ConversationItem? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val text = o.string("text").orEmpty()
            val kind = when (o.string("kind")) {
                "prompt" -> Kind.Prompt(text, o.int("images") ?: 0)

                "text" -> Kind.Text(text)

                "tool" -> Kind.Tool(ConversationTool.parse(o))

                "notice" -> Kind.Notice(text, ConversationNoticeKind.of(o.string("notice"), text))

                "teammate" -> Kind.Teammate(
                    o.objects("messages").orEmpty()
                        .map(ConversationTeammateMessage::parse)
                        .ifEmpty { return null }
                )

                else -> return null
            }
            val media = o.objects("media").orEmpty().mapNotNull(ConversationMedia::parse)
            val turn = o.obj("turn")?.let(ConversationTurnStats::parse)
            val origin = PromptOrigin.parse(o.obj("origin"))
            val checkpoint = o.string("checkpoint")?.takeIf { it.isNotEmpty() }
            return ConversationItem(
                id,
                kind,
                o.numberLong("at"),
                media,
                turn,
                origin,
                checkpoint,
                resumed = o.bool("resumed") ?: false,
                cut = o.bool("cut") ?: false,
                closed = if (o.bool("cut") == true) PromptPieces.closeCut(text) else null,
                undoneFiles = o.strings("undoneFiles").orEmpty(),
                mark = o.string("v")
            )
        }
    }
}

/** One thing the agent did, worded by the Mac to read as a line. */
data class ConversationTool(
    val what: String,
    val verb: String,
    val subject: String,
    /** The subject is a name or a command rather than words. */
    val code: Boolean,
    /** The file it was about, to open. */
    val path: String,
    val added: Int?,
    val removed: Int?,
    val note: String,
    val state: State,
    /** On a to-do update: the whole list after it. */
    val todos: List<ConversationTodo>? = null,
    /** On a subagent's call. */
    val agent: ConversationAgentRun? = null,
    /** On a command still running: the last lines it printed. */
    val tail: List<String>? = null,
    /** On a thought ("Thought for 31s"): its words, when the transcript kept them. */
    val thinking: String = "",
    /** While it runs: what [verb] becomes once it's over ("Ran"). */
    val past: String = "",
    /**
     * On a command still running whose subject is what the agent said it's for: the
     * command, on one line.
     */
    val command: String = "",
    /** The web page it made or changed, to open: an artifact Claude published. */
    val link: String = "",
    /** On a plan put up for approval: the plan, as the Markdown the agent wrote. */
    val plan: String? = null,
    /**
     * On a failed call: a later run of the same step in its turn passed, so it draws as
     * tried again rather than as a failure. The phone works it out; the Mac doesn't say.
     */
    val retried: Boolean = false,
    /** On a failed call that wasn't: another step of its turn worked after it. */
    val gotPast: Boolean = false,
    /** On an edit: its turn edited another file of the same name. */
    val sharesName: Boolean = false,
    /** On a command that's over and ran long enough to say: how many seconds it did. */
    val took: Long? = null,
    /** On a command still running: when it started, in Unix milliseconds, once it was let run. */
    val began: Long? = null
) {
    enum class State { Running, Done, Failed }

    val isRead: Boolean get() = what == "read"

    /** Reading or searching: a run of these folds into one line. */
    val isLookup: Boolean get() = isRead || what == "search"

    /**
     * A command that's over: a run of these folds into one line. One still running keeps
     * its own, with its clock and what it prints.
     */
    val isCommand: Boolean get() = what == "run" && state != State.Running

    val isThought: Boolean get() = what == "think"

    companion object {
        fun parse(o: JsonObject): ConversationTool = ConversationTool(
            what = o.string("what").orEmpty(),
            verb = o.string("verb").orEmpty(),
            subject = o.string("subject").orEmpty(),
            code = o.bool("code") ?: false,
            path = o.string("path").orEmpty(),
            added = o.int("added"),
            removed = o.int("removed"),
            note = o.string("note").orEmpty(),
            state = when (o.string("state")) {
                "running" -> State.Running
                "failed" -> State.Failed
                else -> State.Done
            },
            todos = (o["todos"] as? JsonArray)?.mapNotNull {
                (it as? JsonObject)?.let(ConversationTodo::parse)
            },
            agent = o.obj("agent")?.let(ConversationAgentRun::parse),
            tail = o.strings("tail"),
            thinking = o.string("thinking").orEmpty(),
            past = o.string("past").orEmpty(),
            command = o.string("command").orEmpty(),
            link = o.string("link").orEmpty(),
            plan = o.string("plan"),
            took = o.numberLong("took"),
            began = o.numberLong("began")
        )
    }
}

/** One line of an agent's to-do list, as an update left it. */
data class ConversationTodo(val text: String, val state: State) {
    enum class State { Pending, Active, Done }

    companion object {
        fun parse(o: JsonObject): ConversationTodo = ConversationTodo(
            text = o.string("text").orEmpty(),
            state = when (o.string("state")) {
                "active" -> State.Active
                "done" -> State.Done
                else -> State.Pending
            }
        )
    }
}

/**
 * A subagent's run: its [kind] ("Explore"), and once it's back how many seconds it
 * [took], how many [steps] it took, and the start of its [report] as Markdown. While it
 * works, the [steps] it has taken so far and the newest of them.
 */
data class ConversationAgentRun(
    val kind: String = "",
    val took: Double? = null,
    val steps: Int? = null,
    val report: String = "",
    /** While it works: the newest step it has taken ("Searching retry"). */
    val now: String = "",
    /** How big its context is: what its newest turn read and wrote. */
    val tokens: Long? = null,
    /** Its own transcript says it's over, before the session heard back from it. */
    val ended: Boolean = false,
    /** It's over only because it went quiet: cut off, so it reported nothing. */
    val quiet: Boolean = false
) {
    /** Its own chat can open in place of main's. */
    val hasChat: Boolean get() = kind != WORKFLOW

    companion object {
        /**
         * The kind of a workflow Claude ran: one line for all of its agents, each
         * with a chat of its own, and none of its own (desktop agentsTray.ts).
         */
        const val WORKFLOW = "workflow"

        fun parse(o: JsonObject): ConversationAgentRun = ConversationAgentRun(
            kind = o.string("kind").orEmpty(),
            took = o.number("took"),
            steps = o.numberLong("steps")?.toInt(),
            report = o.string("report").orEmpty(),
            now = o.string("now").orEmpty(),
            tokens = o.numberLong("tokens"),
            ended = o.bool("ended") ?: false,
            quiet = o.bool("quiet") ?: false
        )
    }
}

/** What the Mac pushes of a watched conversation. */
data class ConversationUpdate(
    val id: String,
    /** The newest entries rather than what changed since. */
    val reset: Boolean,
    val items: List<ConversationItem>,
    val more: Boolean,
    val error: String?,
    /** How full the agent's context is; null in a frame that leaves it as it was. */
    val usage: ConversationUsage? = null,
    /** The subagent whose own conversation it is, when it's one's. */
    val agent: String? = null,
    /** What holds the agent up now; nothing does when a frame doesn't say. */
    val held: ConversationHeld? = null,
    /** The mode the agent is in; the Mac can't tell when a frame doesn't say. */
    val mode: ConversationMode? = null,
    /**
     * The messages pinned, on a whole list and whenever they change; null otherwise, and
     * always from a Mac that can't keep them.
     */
    val pins: List<ConversationPin>? = null,
    /** The videos made of its answers, said as [pins] is. */
    val videos: List<AnswerVideo>? = null,
    /** Why none can be made, on a whole list from a Mac that can't make any. */
    val videosOff: String? = null,
    /**
     * The videos the agent itself makes: on a whole list when there are any, and whenever
     * they change.
     */
    val agentVideos: List<AgentVideo>? = null
) {
    /** Its conversation's key in the store, as [conversationKey]. */
    val key: String get() = conversationKey(id, agent)

    companion object {
        fun parse(o: JsonObject): ConversationUpdate = ConversationUpdate(
            id = o.string("id").orEmpty(),
            agent = o.string("agent")?.takeIf { it.isNotEmpty() },
            reset = o.bool("reset") ?: false,
            items = o.objects("items").orEmpty().mapNotNull(ConversationItem::parse),
            more = o.bool("more") ?: false,
            error = if (o.bool("ok") == true) {
                null
            } else {
                o.string("error") ?: "Couldn't read the conversation."
            },
            usage = o.obj("usage")?.let(ConversationUsage::parse),
            held = o.obj("held")?.let { ConversationHeld.parse(it) },
            mode = o.obj("mode")?.let(ConversationMode::parse),
            pins = ConversationPin.list(o),
            videos = AnswerVideo.list(o),
            videosOff = o.string("videosOff"),
            agentVideos = AgentVideo.list(o)
        )
    }
}

/**
 * A conversation's key in the store: its terminal's, or for the own conversation of a
 * subagent the tab's Claude sent off, the terminal's with the call that sent it after it.
 */
fun conversationKey(terminal: String, agent: String?): String =
    if (agent.isNullOrEmpty()) terminal else "$terminal\u0000$agent"

/** The terminal and the subagent's call a [conversationKey] names. */
fun splitConversationKey(key: String): Pair<String, String?> {
    val at = key.indexOf('\u0000')
    return if (at < 0) key to null else key.substring(0, at) to key.substring(at + 1)
}

/** The entries before one, oldest first. */
data class ConversationPage(val items: List<ConversationItem>, val more: Boolean) {
    companion object {
        fun parse(o: JsonObject): ConversationPage = ConversationPage(
            items = o.objects("items").orEmpty().mapNotNull(ConversationItem::parse),
            more = o.bool("more") ?: false
        )
    }
}

/**
 * What an agent tab's screen shows, from its "…" menu's View: the conversation until
 * the terminal is picked.
 */
enum class TerminalViewMode(val id: String) {
    Terminal("terminal"),
    Conversation("conversation");

    companion object {
        fun of(id: String?): TerminalViewMode = entries.firstOrNull { it.id == id } ?: Conversation
    }
}

/**
 * The view an agent tab shows now, and picking another; with how much of the work its
 * conversation shows, its [view].
 */
class TerminalViewChoice(
    val mode: TerminalViewMode,
    val view: ConversationViewMode = ConversationViewMode.Normal,
    val onPickView: (ConversationViewMode) -> Unit = {},
    val onPick: (TerminalViewMode) -> Unit
)
