package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** One choice of a dialog an agent waits on, picked by typing its [key]. */
data class AgentDialogOption(
    val key: String,
    val label: String,
    val description: String,
    /** Picking it doesn't answer: a text box, or "Chat about this". */
    val typed: Boolean,
    /** In a pick-many question, whether its box is ticked; null elsewhere. */
    val checked: Boolean? = null,
    /** In a form, the answer its question already has. */
    val chosen: Boolean = false,
    /** The highlighted option: what Enter picks, and the one a form's preview shows. */
    val selected: Boolean = false,
    /** A text box, answered with what's written in it (PROTOCOL.md, Answering in words). */
    val input: Boolean = false,
    /** What the box holds now, typed in the terminal; "" for nothing. */
    val text: String? = null,
    /** The box's text can also go with a yes: a plan approved with feedback. */
    val approves: Boolean = false,
    /** "Chat about this": ends the question, to talk it over in a reply. */
    val chat: Boolean = false,
    /**
     * A permission prompt's yes or no that also takes words for the agent, as Tab amends it.
     * With [input], the box Tab opens on it (amendBox), answered with the option and its text.
     */
    val amends: Boolean = false
) {
    /** Picking it ticks or clears its box rather than answering. */
    val toggles: Boolean get() = checked != null && !typed

    /** It has a box in a pick-many question: one that toggles, or a text box whose text ticks it. */
    val boxed: Boolean get() = checked != null && (!typed || input)

    companion object {
        /** The key a pick-many question's `submit` types: Tab, shown as ⇥. */
        const val SUBMIT_KEY = "\t"

        fun parse(o: JsonObject): AgentDialogOption? {
            val key = o.string("key")?.takeIf { it.isNotEmpty() } ?: return null
            return AgentDialogOption(
                key = key,
                label = o.string("label").orEmpty(),
                description = o.string("description").orEmpty(),
                typed = o.bool("typed") ?: false,
                checked = o.bool("checked"),
                chosen = o.bool("chosen") ?: false,
                selected = o.bool("selected") ?: false,
                input = o.bool("input") ?: false,
                text = o.string("text"),
                approves = o.bool("approves") ?: false,
                chat = o.bool("chat") ?: false,
                amends = o.bool("amends") ?: false
            )
        }
    }
}

/**
 * The choice an agent's CLI draws at the bottom of its terminal — a permission
 * prompt, a plan to approve, a question form — as the Mac read it off the screen
 * (PROTOCOL.md, Answering a dialog in the app).
 */
data class AgentDialog(
    /** Changes when the question or its choices do, not when the highlight moves. */
    val id: String,
    val question: String,
    val details: List<String>,
    val options: List<AgentDialogOption>,
    /** A pick-many question's way on: "Submit", or "Next" when another question follows. */
    val submit: AgentDialogOption? = null,
    /** A form's tabs: its questions, then Submit. */
    val tabs: List<AgentDialogTab>? = null,
    /** The rows of the preview beside the options, the highlighted option's. */
    val preview: List<String>? = null,
    /** The note its question takes with the answer, "" before one is written; null for none. */
    val note: String? = null,
    /**
     * The rest of what it is about, past [details], for a card with room for it: an MCP
     * tool's description under its name.
     */
    val more: List<String> = emptyList(),
    /**
     * What Claude says about the call under its last dashed rule, above the question (a
     * command's warning, an MCP tool's description), for a card that shows the call
     * itself in place of [details].
     */
    val remarks: List<String> = emptyList(),
    /** An MCP server's form, in place of options: [question] is its message. */
    val mcpForm: McpForm? = null,
    /**
     * What the agent has to say before it goes on, rather than a question about a call it
     * waits on.
     */
    val notice: Boolean = false,
    /** How many rows of its start the terminal has no room to draw; 0 for none. */
    val folded: Int = 0,
    /** How many of its answers the terminal has no room to draw; 0 for none. */
    val unlisted: Int = 0,
    /**
     * Asked beside the agent's message box, which still takes messages: Claude's sandbox,
     * whether to let a command reach a site or a folder.
     */
    val aside: Boolean = false,
    /** Which of the prompts waiting it is, while there are several: "1 of 3". */
    val place: String? = null
) {
    /**
     * Whether answering [option] ends the question: a ticked box doesn't, nor a form's
     * answer before its Submit step. "Chat about this" ends it whole.
     */
    fun ends(option: AgentDialogOption): Boolean =
        option.chat || (!option.boxed && tabs?.lastOrNull()?.current != false)

    /** It's the question a proposed plan waits on (the desktop's conversation/planAsk.ts). */
    val asksAboutPlan: Boolean
        get() = options.any { it.approves } || asksToProceed.containsMatchIn(question)

    companion object {
        private val asksToProceed =
            Regex("would you like to proceed\\?\\s*$", RegexOption.IGNORE_CASE)

        /** Null without an id, or with fewer than two things to pick and no MCP form. */
        fun parse(o: JsonObject?): AgentDialog? {
            val id = o?.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val options = o.objects("options").orEmpty().mapNotNull(AgentDialogOption::parse)
            val submit = o.obj("submit")?.let(AgentDialogOption::parse)
            val mcpForm = McpForm.parse(o.obj("mcpForm"))
            val unlisted = o.int("unlisted") ?: 0
            if (options.size + unlisted < 2 && mcpForm == null && submit == null) return null
            return AgentDialog(
                id = id,
                question = o.string("question").orEmpty(),
                details = o.strings("details").orEmpty(),
                options = options,
                submit = submit,
                tabs = o.objects("tabs")?.map(AgentDialogTab::parse)?.takeIf { it.isNotEmpty() },
                preview = o.strings("preview"),
                note = o.string("note"),
                more = o.strings("more").orEmpty(),
                remarks = o.strings("remarks").orEmpty(),
                mcpForm = mcpForm,
                notice = o.bool("notice") ?: false,
                folded = o.int("folded") ?: 0,
                unlisted = unlisted,
                aside = o.bool("aside") ?: false,
                place = o.string("place")?.takeIf { it.isNotEmpty() }
            )
        }
    }
}

/**
 * The Mac's answer to `agentDialog`: the report waiting on a terminal (its status
 * [key] and [ts]) and the dialog its screen shows, if any, or else how the [screen]
 * ends.
 */
data class AgentDialogRead(
    val project: String,
    val terminalId: String,
    val key: String,
    val ts: Long,
    val dialog: AgentDialog?,
    val screen: List<String> = emptyList()
) {
    /** Whether [other] was read in the same wait: asked again, a question has a report of its own. */
    fun sameWait(other: AgentDialogRead): Boolean = key == other.key && ts == other.ts

    companion object {
        fun parse(o: JsonObject): AgentDialogRead = AgentDialogRead(
            project = o.string("project").orEmpty(),
            terminalId = o.string("terminalId").orEmpty(),
            key = o.string("key").orEmpty(),
            ts = o.long("ts") ?: 0,
            dialog = AgentDialog.parse(o.obj("dialog")),
            screen = o.strings("screen").orEmpty()
        )
    }
}
