package cx.lpm.mobile.core.demo

// Demo Mode's models: what a Claude or Codex tab runs on (`chatModel`), and pointing it at
// another model or level (`setChatModel`).

private class DemoModel(val value: String, val label: String, val name: String = label)

private val MODELS = mapOf(
    "claude" to listOf(
        DemoModel("fable", "Fable", "Fable 5.2"),
        DemoModel("opus", "Opus", "Opus 5.6"),
        DemoModel("sonnet", "Sonnet", "Sonnet 5.6"),
        DemoModel("haiku", "Haiku", "Haiku 5.5")
    ),
    "codex" to listOf(
        DemoModel("gpt-6.1-sol", "GPT-6.1 Sol"),
        DemoModel("gpt-6-astra", "GPT-6 Astra"),
        DemoModel("gpt-5.5", "GPT-5.5")
    )
)

private val LEVELS =
    listOf("low" to "Low", "medium" to "Medium", "high" to "High", "xhigh" to "Extra High")

private const val ULTRACODE = "ultracode"

private fun levels(cli: String): List<Pair<String, String>> =
    if (cli == "claude") LEVELS + ("max" to "Max") + (ULTRACODE to "Ultracode") else LEVELS

internal fun DemoServer.registerChatModelHandlers() {
    register("chatModel") { o -> push(chatModelReply(o)) }
    register("setChatModel") { o ->
        val model = o.string("model").orEmpty()
        val effort = o.string("effort").orEmpty()
        updateTerminal(o.string("terminalId").orEmpty()) { term ->
            val list = MODELS[term.cli] ?: return@updateTerminal
            if (list.any { it.value == model }) term.model = model
            if (levels(term.cli).any { it.first == effort }) {
                val off = effort == ULTRACODE && term.effort == effort
                term.effort = if (off) "high" else effort
            }
        }
        pushAfter(0.4, chatModelReply(o))
    }
}

private fun DemoServer.chatModelReply(o: Dict): Dict {
    val reply = mutableMapOf<String, Any?>("t" to o["t"], "reqId" to (o["reqId"] ?: ""))
    val model = demoChatModel(o.string("terminalId").orEmpty())
    reply["ok"] = model != null
    if (model != null) {
        reply["model"] = model
    } else {
        reply["error"] = "The agent isn't running in this tab."
    }
    return reply
}

private fun DemoServer.demoChatModel(id: String): Dict? {
    val term = demoTerminal(id) ?: return null
    val list = MODELS[term.cli] ?: return null
    val now = list.firstOrNull { it.value == term.model } ?: list.first()
    val levels = levels(term.cli)
    val level = levels.firstOrNull { it.first == term.effort } ?: levels[2]
    return mapOf(
        "cli" to term.cli,
        "model" to now.value,
        "label" to now.name,
        "effort" to level.first,
        "effortLabel" to level.second,
        "models" to list.map {
            mapOf("value" to it.value, "label" to if (it === now) it.name else it.label)
        },
        "more" to emptyList<Dict>(),
        "efforts" to levels.map { mapOf("value" to it.first, "label" to it.second) }
    )
}
