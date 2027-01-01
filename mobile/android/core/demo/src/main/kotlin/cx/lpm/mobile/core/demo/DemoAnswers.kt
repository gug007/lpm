package cx.lpm.mobile.core.demo

/**
 * Demo handler for the terminal copy key: the answers the scripted Claude session has
 * put on screen so far, newest first, as markdown (iOS `DemoAnswers.swift`).
 */
internal fun DemoServer.registerAnswersHandlers() {
    register("answers") { o ->
        val past = o.dict("session")
        if (past != null) {
            answerPastSession(past, o.string("project").orEmpty(), o["reqId"] ?: "")
            return@register
        }
        val id = o.string("id").orEmpty()
        val limit = (o.int("limit") ?: 1).coerceIn(1, 20)
        val answers = world.agentAnswers[id].orEmpty()
            .takeLast(limit)
            .reversed()
            .map { answer ->
                val o = mutableMapOf<String, Any?>("text" to answer.text, "at" to answer.at)
                if (answer.media.isNotEmpty()) o["media"] = answer.media
                o
            }
        pushAfter(
            0.25,
            mapOf(
                "t" to "answers",
                "id" to id,
                "reqId" to (o["reqId"] ?: ""),
                "ok" to true,
                "answers" to answers
            )
        )
    }
}

private fun DemoServer.answerPastSession(past: Dict, project: String, reqId: Any) {
    val reply = mutableMapOf<String, Any?>("t" to "answers", "id" to "", "reqId" to reqId)
    if (past.string("provider") in listOf("claude", "codex", "opencode")) {
        val answer = demoSessions(project)
            .firstOrNull { it.sessionId == past.string("sessionId") }?.answer
        reply["ok"] = true
        reply["answers"] = listOfNotNull(answer?.let { mapOf("text" to it) })
    } else {
        reply["ok"] = false
        reply["error"] = "unsupported agent provider"
    }
    pushAfter(0.25, reply)
}

/**
 * Keep an answer the demo agent just printed, its terminal styling turned back into the
 * markdown a real transcript holds.
 */
internal fun DemoServer.demoRecordAnswer(id: String, ansi: String) {
    val text = markdown(ansi)
    val media = if ("screenshots/summary-card.png" in text) {
        listOf(SUMMARY_CARD_SHOT)
    } else {
        emptyList()
    }
    world.agentAnswers.getOrPut(id) { mutableListOf() } +=
        DemoWorld.AgentAnswer(text, nowMillis(), media)
}

private fun markdown(ansi: String): String = ansi.substringAfter("⏺")
    .replace(Regex("\u001B\\[1m(.*?)\u001B\\[0m"), "**$1**")
    .replace(Regex("\u001B\\[[0-9;?]*[A-Za-z]"), "")
    .replace("\r\n", "\n")
    .replace("  • ", "- ")
    .trim()
