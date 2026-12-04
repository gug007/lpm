package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** One choice of a dialog an agent waits on, picked by typing its [key]. */
data class AgentDialogOption(
    val key: String,
    val label: String,
    val description: String,
    /** Picking it opens a text box in the terminal instead of answering. */
    val typed: Boolean,
    /** In a pick-many question, whether its box is ticked; null elsewhere. */
    val checked: Boolean? = null,
    /** In a form, the answer its question already has. */
    val chosen: Boolean = false,
    /** The highlighted option: what Enter picks, and the one a form's preview shows. */
    val selected: Boolean = false
) {
    /** Picking it ticks or clears its box rather than answering. */
    val toggles: Boolean get() = checked != null && !typed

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
                selected = o.bool("selected") ?: false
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
    val note: String? = null
) {
    /**
     * Whether picking [option] ends the question: a ticked box doesn't, nor a form's
     * answer before its Submit step.
     */
    fun ends(option: AgentDialogOption): Boolean =
        !option.toggles && tabs?.lastOrNull()?.current != false

    companion object {
        /** Null without an id, or with fewer than two options to pick from. */
        fun parse(o: JsonObject?): AgentDialog? {
            val id = o?.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val options = o.objects("options").orEmpty().mapNotNull(AgentDialogOption::parse)
            if (options.size < 2) return null
            return AgentDialog(
                id = id,
                question = o.string("question").orEmpty(),
                details = o.strings("details").orEmpty(),
                options = options,
                submit = o.obj("submit")?.let(AgentDialogOption::parse),
                tabs = o.objects("tabs")?.map(AgentDialogTab::parse)?.takeIf { it.isNotEmpty() },
                preview = o.strings("preview"),
                note = o.string("note")
            )
        }
    }
}

/**
 * The Mac's answer to `agentDialog`: the report waiting on a terminal (its status
 * [key] and [ts]) and the dialog its screen shows, if any.
 */
data class AgentDialogRead(
    val project: String,
    val terminalId: String,
    val key: String,
    val ts: Long,
    val dialog: AgentDialog?
) {
    companion object {
        fun parse(o: JsonObject): AgentDialogRead = AgentDialogRead(
            project = o.string("project").orEmpty(),
            terminalId = o.string("terminalId").orEmpty(),
            key = o.string("key").orEmpty(),
            ts = o.long("ts") ?: 0,
            dialog = AgentDialog.parse(o.obj("dialog"))
        )
    }
}
