package cx.lpm.mobile.core.demo

/**
 * Demo handler for the terminal copy key: the answers the scripted Claude session has
 * put on screen so far, newest first, as markdown (iOS `DemoAnswers.swift`).
 */
internal fun DemoServer.registerAnswersHandlers() {
    register("answers") { o ->
        val id = o.string("id").orEmpty()
        val limit = (o.int("limit") ?: 1).coerceIn(1, 20)
        val answers = world.agentAnswers[id].orEmpty()
            .takeLast(limit)
            .reversed()
            .map { mapOf("text" to it.text, "at" to it.at) }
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

/**
 * Keep an answer the demo agent just printed, its terminal styling turned back into the
 * markdown a real transcript holds.
 */
internal fun DemoServer.demoRecordAnswer(id: String, ansi: String) {
    world.agentAnswers.getOrPut(id) { mutableListOf() } +=
        DemoWorld.AgentAnswer(markdown(ansi), nowMillis())
}

private fun markdown(ansi: String): String = ansi.substringAfter("⏺")
    .replace(Regex("\u001B\\[1m(.*?)\u001B\\[0m"), "**$1**")
    .replace(Regex("\u001B\\[[0-9;?]*[A-Za-z]"), "")
    .replace("\r\n", "\n")
    .replace("  • ", "- ")
    .trim()
