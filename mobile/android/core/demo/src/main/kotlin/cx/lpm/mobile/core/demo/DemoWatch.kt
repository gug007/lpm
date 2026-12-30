package cx.lpm.mobile.core.demo

// The alerts the demo Mac would push about what waits on an answer, built as the Mac
// builds them (PROTOCOL.md, Answering from a notification): a question an agent asks,
// with its choices and text box, and an automation's question. lpm Link on the watch
// lists these in Demo Mode, where no push comes (iOS DemoWatch.swift).

private const val MAX_CHOICES = 6
private const val MAX_OPTION_CHARS = 80

/** Each alert as the JSON a push carries; read on the demo's own thread. */
fun DemoServer.watchAlerts(): List<String> = demoWatchAlerts().map(::encodeJson)

internal fun DemoServer.demoWatchAlerts(): List<Dict> = agentAlerts() + automationAlerts()

private fun DemoServer.agentAlerts(): List<Dict> = world.projects.flatMap { project ->
    project.status.filter { it.value == "Waiting" }.mapNotNull { status ->
        val dialog = demoQuestion(status.paneID, project.name) ?: return@mapNotNull null
        val choices = choices(dialog) ?: return@mapNotNull null
        mapOf(
            "serverId" to DemoServer.SERVER_ID,
            "project" to project.name,
            "projectLabel" to project.label,
            "target" to "terminal",
            "terminal" to (demoTerminal(status.paneID)?.label ?: ""),
            "terminalId" to status.paneID,
            "status" to "Waiting",
            "ts" to status.timestamp,
            "key" to status.key,
            "actions" to if ("inputKey" in choices) listOf("pick", "input") else listOf("pick"),
            "dialog" to choices
        )
    }
}

/**
 * A question one press answers: its plain choices and the box an answer can be written
 * in. Null for a form, or a long list.
 */
private fun choices(dialog: DemoDialog): Dict? {
    if (dialog.tabs != null) return null
    val plain = dialog.options.filter { !it.typed }
    if (plain.isEmpty() || plain.size > MAX_CHOICES) return null
    return buildMap {
        put("id", dialog.id)
        put("question", dialog.question)
        put("details", dialog.details)
        put(
            "choices",
            plain.map { option ->
                buildMap {
                    put("key", option.key)
                    put("label", option.label)
                    if (option.description.isNotEmpty()) put("description", option.description)
                }
            }
        )
        dialog.options.firstOrNull { it.input }?.let {
            put("inputKey", it.key)
            put("input", it.label)
        }
    }
}

private fun DemoServer.automationAlerts(): List<Dict> = world.jobs.mapNotNull { job ->
    val open = world.openAsk(job) ?: return@mapNotNull null
    val ask = ask(open) ?: return@mapNotNull null
    val at = open.long("askedAt") ?: open.long("at") ?: 0L
    mapOf(
        "serverId" to DemoServer.SERVER_ID,
        "project" to job.project,
        "projectLabel" to (world.project(job.project)?.label ?: job.project),
        "target" to "automation",
        "terminal" to job.label,
        "automationId" to job.id,
        "status" to "Waiting for your answer · ${ask.string("text").orEmpty()}",
        "ts" to at * 1000,
        "key" to "automation:${job.id}",
        "actions" to listOf("answerJob"),
        "ask" to ask
    )
}

/** One question a press or a few words answer: yes or no, one pick from a short list, or words. */
private fun ask(open: Dict): Dict? {
    val q = open.dicts("questions")?.singleOrNull() ?: return null
    val id = open.string("id") ?: return null
    val type = q.string("type").orEmpty()
    val out = mutableMapOf<String, Any?>(
        "id" to id,
        "question" to q.string("id").orEmpty(),
        "type" to type,
        "text" to q.string("text").orEmpty()
    )
    when (type) {
        "confirm" -> {
            out["yes"] = q.string("yes") ?: "Yes"
            out["no"] = q.string("no") ?: "No"
        }

        "choice" -> {
            val labels = q.list("options").orEmpty().mapNotNull {
                it.asDict()?.string("label")
                    ?: it.asString()
            }
            if (q.bool("multiple") == true || labels.isEmpty() || labels.size > MAX_CHOICES ||
                labels.any { it.length > MAX_OPTION_CHARS }
            ) {
                return null
            }
            out["options"] = labels
            if (q.bool("other") == true) out["other"] = true
        }

        "text" -> Unit

        else -> return null
    }
    return out
}
