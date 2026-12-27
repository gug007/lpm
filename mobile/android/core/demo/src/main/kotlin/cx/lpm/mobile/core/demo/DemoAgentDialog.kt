package cx.lpm.mobile.core.demo

// Demo handlers for the dialog a waiting agent shows (`agentDialog`) and a pick from it
// (`answerAgent` with `action: "pick"`), a form action (`"form"`), or an answer written in
// its text box (`"input"`). The storefront Claude tab ends its sample run asking whether
// to update the cart badge; answered here, it replies in the terminal as it does to a
// typed prompt, or on a yes asks its form of questions about the badge first
// (DemoAskForm.kt). An agent that needs a yes to go on asks as DemoApprovals.kt has it.

internal const val DIALOG_TERMINAL = "demo-storefront-claude"

internal data class DemoDialogOption(
    val key: String,
    val label: String,
    val description: String,
    val typed: Boolean,
    val chosen: Boolean = false,
    val selected: Boolean = false,
    val input: Boolean = false,
    val text: String? = null,
    val approves: Boolean = false,
    val chat: Boolean = false,
    val amends: Boolean = false
)

internal data class DemoDialogTab(val label: String, val done: Boolean, val current: Boolean)

internal data class DemoDialog(
    val id: String,
    val question: String,
    val details: List<String>,
    val options: List<DemoDialogOption>,
    val tabs: List<DemoDialogTab>? = null,
    val preview: List<String>? = null,
    val note: String? = null,
    val place: String? = null
)

private val cartBadge = DemoDialog(
    id = "demo-cart-badge",
    question = "Update the cart badge to match the new checkout flow?",
    details = emptyList(),
    options = listOf(
        DemoDialogOption(
            "1",
            "Yes, update it",
            "Show the step count in the badge",
            typed = false,
            selected = true
        ),
        DemoDialogOption("2", "Not now", "", typed = false),
        DemoDialogOption("3", "Type something.", "", typed = true, input = true, text = "")
    )
)

internal fun DemoServer.registerAgentDialogHandlers() {
    register("agentDialog") { o ->
        val project = o.string("project").orEmpty()
        val terminal = o.string("terminalId").orEmpty()
        val reply = mutableMapOf<String, Any?>(
            "t" to "agentDialog",
            "project" to project,
            "terminalId" to terminal,
            "dialog" to null
        )
        waitingStatus(project, terminal)?.let { waiting ->
            reply["key"] = waiting.key
            reply["ts"] = waiting.timestamp
            demoDialog(terminal, waiting.key)?.let { reply["dialog"] = it.json() }
        }
        push(reply)
    }
}

internal fun DemoServer.answerDemoDialog(o: Dict) {
    val terminal = o.string("terminalId").orEmpty()
    val option = o.string("option").orEmpty()
    val reply = mutableMapOf<String, Any?>("t" to "answerAgent", "ok" to true)
    o["reqId"]?.let { reply["reqId"] = it }
    val (shown, shownError) = shownDialog(o)
    val error = shownError ?: "That choice isn't one the question offers.".takeIf {
        shown?.options?.none { it.key == option } != false
    }
    if (error != null) {
        reply["ok"] = false
        reply["error"] = error
    }
    pushAfter(0.3) {
        if (reply["ok"] != true) return@pushAfter reply
        val form = world.askForms[terminal]
        if (form != null) {
            val (next, outcome) = form.pick(option)
            world.askForms = world.askForms + (terminal to next)
            endDemoForm(terminal, outcome)
            return@pushAfter reply
        }
        world.approvals[terminal]?.let { approval ->
            demoApprove(terminal, approval, DemoYes(option))
            return@pushAfter reply
        }
        world.answeredDialogs = world.answeredDialogs + terminal
        val typed = shown?.options?.firstOrNull { it.key == option }?.typed ?: false
        if (option == "1") {
            claudeRespond(
                terminal,
                said = "A few questions about the badge first.",
                asking = DemoAskForm()
            )
        } else if (!typed) {
            claudeRespond(terminal)
        }
        reply
    }
}

/** An answer written in the question's text box, which Claude takes as told. */
internal fun DemoServer.answerDemoInput(o: Dict) {
    val terminal = o.string("terminalId").orEmpty()
    val text = DemoAskForm.oneLine(o.string("text").orEmpty())
    val reply = mutableMapOf<String, Any?>("t" to "answerAgent", "ok" to true)
    o["reqId"]?.let { reply["reqId"] = it }
    val (shown, shownError) = shownDialog(o)
    val error = shownError ?: inputError(shown, o, text)
    if (error != null) {
        reply["ok"] = false
        reply["error"] = error
    }
    pushAfter(0.3) {
        if (reply["ok"] != true) return@pushAfter reply
        world.approvals[terminal]?.let { approval ->
            val option = o.string("option").orEmpty()
            demoApprove(terminal, approval, DemoYes(option, text, o.bool("approve") == true))
            return@pushAfter reply
        }
        world.answeredDialogs = world.answeredDialogs + terminal
        claudeRespond(terminal, said = "Got it — I'll update the cart badge your way: $text")
        reply
    }
}

private fun inputError(dialog: DemoDialog?, o: Dict, text: String): String? {
    val box = dialog?.options?.firstOrNull {
        it.key == o.string("option") && (it.input || it.amends)
    }
        ?: return "That choice takes no text."
    if (o["approve"] == true && !box.approves) return "That answer can't approve anything."
    return if (text.isEmpty()) "Write an answer first." else null
}

/**
 * A form action: the keys Claude Code takes for a tab, the next question, the highlight,
 * the note or cancel, done on the form on screen.
 */
internal fun DemoServer.answerDemoForm(o: Dict) {
    val terminal = o.string("terminalId").orEmpty()
    val reply = mutableMapOf<String, Any?>("t" to "answerAgent", "ok" to true)
    o["reqId"]?.let { reply["reqId"] = it }
    val error = shownDialog(o).second
    pushAfter(0.2) {
        if (error != null) {
            reply["ok"] = false
            reply["error"] = error
            return@pushAfter reply
        }
        val form = world.askForms[terminal] ?: return@pushAfter reply
        val (next, outcome) = form.act(o.dict("form").orEmpty())
        if (outcome is DemoAskForm.Outcome.Refused) {
            reply["ok"] = false
            reply["error"] = outcome.why
            return@pushAfter reply
        }
        world.askForms = world.askForms + (terminal to next)
        endDemoForm(terminal, outcome)
        reply
    }
}

private fun DemoServer.endDemoForm(terminal: String, outcome: DemoAskForm.Outcome) {
    when (outcome) {
        DemoAskForm.Outcome.Submitted ->
            claudeRespond(terminal, said = world.askForms[terminal]?.summary)

        DemoAskForm.Outcome.Cancelled ->
            claudeRespond(terminal, said = "No problem — I'll leave the cart badge as it is.")

        DemoAskForm.Outcome.Moved, is DemoAskForm.Outcome.Refused -> Unit
    }
}

/** The dialog an answer was made on, as the terminal still shows it, or why it can't be. */
private fun DemoServer.shownDialog(o: Dict): Pair<DemoDialog?, String?> {
    val terminal = o.string("terminalId").orEmpty()
    val waiting = waitingStatus(o.string("project").orEmpty(), terminal)
    val shown = waiting?.let { demoDialog(terminal, it.key) }
    if (waiting?.key != o.string("key") || waiting?.timestamp != o.long("ts") || shown == null) {
        return null to "This prompt was already answered."
    }
    if (shown.id != o.string("dialog")) {
        return null to "The question changed. Check it again before answering."
    }
    return shown to null
}

/** The question the tab's agent waits on, if it asks one. */
internal fun DemoServer.demoQuestion(terminal: String, project: String): DemoDialog? =
    waitingStatus(project, terminal)?.let { demoDialog(terminal, it.key) }

private fun DemoServer.waitingStatus(project: String, terminal: String): DemoWorld.Status? {
    val idx = world.projectIndex(project) ?: return null
    return world.projects[idx].status.firstOrNull { it.paneID == terminal && it.value == "Waiting" }
}

private fun DemoServer.demoDialog(terminal: String, key: String): DemoDialog? {
    if (!key.startsWith("claude_code_")) return null
    world.approvals[terminal]?.let { return approvalDialog(it) }
    if (terminal != DIALOG_TERMINAL) return null
    world.askForms[terminal]?.let { return it.dialog }
    return if (terminal in world.answeredDialogs) null else cartBadge
}

private fun DemoDialog.json(): Dict = buildMap {
    put("id", id)
    put("question", question)
    put("details", details)
    put(
        "options",
        options.map {
            buildMap {
                put("key", it.key)
                put("label", it.label)
                put("description", it.description)
                put("typed", it.typed)
                if (it.chosen) put("chosen", true)
                if (it.selected) put("selected", true)
                if (it.input) put("input", true)
                it.text?.let { text -> put("text", text) }
                if (it.approves) put("approves", true)
                if (it.chat) put("chat", true)
                if (it.amends) put("amends", true)
            }
        }
    )
    tabs?.let { tabs ->
        put(
            "tabs",
            tabs.map { mapOf("label" to it.label, "done" to it.done, "current" to it.current) }
        )
    }
    preview?.let { put("preview", it) }
    note?.let { put("note", it) }
    place?.let { put("place", it) }
}
