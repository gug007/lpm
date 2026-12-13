package cx.lpm.mobile.core.demo

/*
 * How the demo Mac reads a Talk sentence (iOS `DemoTalkReply`), in order: a change to
 * the plan the phone shows, a question it answers, a sentence of several plans
 * ("restart storefront then have claude fix the tests in blog"), else one plan.
 * Answers and plans of several only for a phone whose `can` names them.
 */

private val questionStart = Regex("^(what|what's|whats|is|are|which|how many|who)\\b|\\?$")
private val thenSplit = Regex("\\s*,?\\s*\\b(?:and then|then)\\b\\s*", RegexOption.IGNORE_CASE)

internal fun DemoServer.demoTalkReply(
    text: String,
    can: Set<String>,
    focus: String,
    current: Dict?
): Dict {
    if (current != null) return demoTalkChange(text, current)
    val words = text.lowercase()
    if (can.contains("answer") && demoTalkQuestion(words)) return demoTalkAnswer(words)
    val pieces = demoTalkPieces(text)
    if (can.contains("parts") && pieces.size > 1) return demoTalkParts(pieces, focus)
    return demoTalkPlan(text, focus)
}

internal fun demoTalkHasWord(words: String, word: String): Boolean =
    Regex("\\b$word\\b").containsMatchIn(words)

internal fun demoTalkQuestion(words: String): Boolean = questionStart.containsMatchIn(words)

internal fun demoTalkPieces(text: String): List<String> =
    text.split(thenSplit).map { it.trimmingWhitespacesAndNewlines() }.filter { it.isNotEmpty() }

/** "what's running?" from the projects' services, "is the agent done?" from the open agent tabs. */
private fun DemoServer.demoTalkAnswer(words: String): Dict {
    val title: String
    val lines: List<String>
    if (listOf("agent", "claude", "codex", "done", "working").any { words.contains(it) }) {
        val tabs = demoTalkTabs
        title = when (tabs.size) {
            0 -> "No agent is open."
            1 -> "1 agent tab open."
            else -> "${tabs.size} agent tabs open."
        }
        lines =
            tabs.take(8).map {
                "${it.string("label").orEmpty()} · ${it.string("project").orEmpty()}"
            }
    } else {
        val running = world.projects.filter { it.running }
        title = if (running.isEmpty()) "Nothing is running." else "${running.size} running."
        lines = running.take(8).map { p ->
            "${p.label.ifEmpty {
                p.name
            }}: ${p.services.filter { it.running }.joinToString(", ") { it.name }}."
        }
    }
    return mapOf(
        "ok" to true,
        "answer" to
            mapOf(
                "title" to title,
                "lines" to lines,
                "say" to (listOf(title) + lines).joinToString(" ")
            )
    )
}

private fun DemoServer.demoTalkParts(pieces: List<String>, focus: String): Dict {
    val parts = mutableListOf<Dict>()
    for (piece in pieces.take(4)) {
        val one = demoTalkPlan(piece, focus)
        val plan = one.dict("plan")
        if (one["ok"] != true || plan == null) return one
        parts += plan + ("candidates" to (one["candidates"] ?: emptyList<String>()))
    }
    val plan = demoTalkBlankPlan + mapOf("kind" to "parts", "parts" to parts)
    return mapOf(
        "ok" to true,
        "plan" to plan,
        "candidates" to emptyList<String>(),
        "tabs" to demoTalkTabs
    )
}

/**
 * "make it a worktree", "use Codex": the plan on screen with where it runs or its agent
 * changed, a plan of several in each of its new agents.
 */
private fun DemoServer.demoTalkChange(text: String, current: Dict): Dict {
    val words = text.lowercase()
    val place = when {
        words.contains("worktree") -> "worktree"
        demoTalkHasWord(words, "duplicate") || demoTalkHasWord(words, "copy") -> "copy"
        words.contains("in the project") || demoTalkHasWord(words, "here") -> "here"
        else -> null
    }
    val agent = demoAgentOptions.firstOrNull { option ->
        val id = option.string("id").orEmpty().lowercase()
        val label = option.string("label").orEmpty().lowercase()
        (id.isNotEmpty() && words.contains(id)) || (label.isNotEmpty() && words.contains(label))
    }?.string("id")
    if (place == null && agent == null) {
        return mapOf(
            "ok" to false,
            "error" to "I didn't catch what to change.",
            "unsupported" to false
        )
    }
    fun changed(plan: Dict): Dict {
        val out = plan.toMutableMap()
        if (place != null) {
            val label = plan.string("label").orEmpty()
            out["where"] = place
            out["label"] = if (place == "here") "" else label.ifEmpty { "talk" }
        }
        if (agent != null) {
            out["agent"] = agent
            out.remove("model")
            out.remove("effort")
        }
        return out
    }
    val plan = if (current.string("kind") == "parts") {
        current + (
            "parts" to current.dicts("parts").orEmpty().map {
                if ((it.string("kind") ?: "agent") == "agent") changed(it) else it
            }
            )
    } else {
        changed(current)
    }
    return mapOf(
        "ok" to true,
        "plan" to plan,
        "candidates" to emptyList<String>(),
        "tabs" to demoTalkTabs
    )
}
