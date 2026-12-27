package cx.lpm.mobile.core.demo

/** What a tab's agent waits for a yes to. */
internal sealed interface DemoApproval {
    data object Migrate : DemoApproval

    data object Route : DemoApproval

    /** A plan for [prompt], with what was [asked] of it since. */
    data class Plan(val prompt: String, val asked: List<String>) : DemoApproval
}

/** The [option] picked, and what was [said] when words went with it. */
internal data class DemoYes(
    val option: String,
    val said: String = "",
    val approve: Boolean = false
) {
    val denied: Dict
        get() = mapOf(
            "state" to "failed",
            "note" to if (said.isEmpty()) "denied" else "denied · $said"
        )
}

/*
 * The agent at work in api-gateway, sent its first message: it goes on to a command and an
 * edit that each need a yes, "1 of 2" and "2 of 2", next to a command that doesn't, and
 * once both are answered it says what it did (iOS `DemoApprovals.swift`).
 */

/** Takes [prompt] as that message, when it is. */
internal fun DemoServer.demoAsksApproval(id: String, prompt: String): Boolean {
    val term = demoTerminal(id) ?: return false
    val last = world.conversations[id]?.lastOrNull()?.string("id")
    if (prompt.isEmpty() || videoReply(prompt) != null || id != AGENT_AT_WORK ||
        last != "$id/go-test"
    ) {
        return false
    }
    demoConversationChange(
        id,
        "go-test",
        mapOf("state" to "done", "verb" to "Ran", "note" to "14 passed")
    )
    demoConversationPrompt(id, prompt)
    updateTerminal(id) { it.responding = true }
    demoSetAgentStatus(
        term.project,
        listOf(statusEntry(id, "Running", 10)),
        keepingOthers = true
    )
    emit(id, "\r\n")
    demoGoesOn(id, after = 1.1) {
        val said = "The limiter holds in every test. What's left is its table and the route."
        demoConversationText(id, said)
        approvalSteps.forEach { (name, item) -> demoConversationAdd(id, item, name) }
        emit(
            id,
            "$TEXT_DOT $said\r\n\r\n" +
                "$STEP_DOT ${BOLD}Bash$RESET(go vet ./...)\r\n" +
                "  $DIM⎿  Running…$RESET\r\n\r\n" +
                "$STEP_DOT ${BOLD}Bash$RESET(go run ./cmd/migrate up)\r\n" +
                "  $DIM⎿  Waiting…$RESET\r\n\r\n" +
                "$STEP_DOT ${BOLD}Update$RESET(internal/routes.go)\r\n" +
                "  $DIM⎿  Waiting…$RESET\r\n\r\n"
        )
        demoWaits(id, DemoApproval.Migrate)
    }
    return true
}

/** Answers what the tab's agent waits for. */
internal fun DemoServer.demoApprove(id: String, approval: DemoApproval, answer: DemoYes) {
    val term = demoTerminal(id) ?: return
    world.approvals -= id
    updateTerminal(id) { it.responding = true }
    demoSetAgentStatus(
        term.project,
        listOf(statusEntry(id, "Running", 10)),
        keepingOthers = true
    )
    val yes = answer.option != "3"
    when (approval) {
        DemoApproval.Migrate -> {
            demoConversationChange(
                id,
                "migrate",
                if (yes) mapOf("began" to nowMillis()) else answer.denied + ("verb" to "Ran")
            )
            demoGoesOn(id, after = 0.9) { demoWaits(id, DemoApproval.Route) }
        }

        DemoApproval.Route -> {
            val went = if (yes) mapOf("state" to "done") else answer.denied
            demoConversationChange(id, "route", went + ("verb" to "Edited"))
            demoGoesOn(id, after = 3.0) { demoLimited(id) }
        }

        is DemoApproval.Plan -> demoAnswerPlan(id, approval, answer)
    }
}

/** Both answered: what still ran ends, and the agent says how it went. */
private fun DemoServer.demoLimited(id: String) {
    val names = approvalSteps.associate { (name, _) -> "$id/$name" to name }
    val steps = world.conversations[id].orEmpty().filter { it["id"] in names }
    steps.filter { it["state"] == "running" }.forEach { step ->
        demoConversationChange(
            id,
            names.getValue(step.string("id").orEmpty()),
            mapOf("state" to "done", "verb" to "Ran")
        )
    }
    demoEndTurn(id, if (steps.any { it["state"] == "failed" }) LEFT_OUT else LIMITED_REPORT)
}

/** The agent's turn ends with [said], and it takes what waited in its queue. */
internal fun DemoServer.demoEndTurn(id: String, said: String) {
    val project = demoTerminal(id)?.project ?: return
    demoConversationText(id, said)
    demoRecordAnswer(id, "$TEXT_DOT $said")
    updateTerminal(id) { it.responding = false }
    demoSetAgentStatus(project, listOf(statusEntry(id, "Done", 20)), keepingOthers = true)
    emit(id, "$TEXT_DOT ${said.replace("\n", "\r\n  ")}\r\n\r\n$BOLD>$RESET ")
    flushQueuedClaude(id)
}

/** The agent waits for a yes to [approval]. */
internal fun DemoServer.demoWaits(id: String, approval: DemoApproval) {
    val project = demoTerminal(id)?.project ?: return
    world.approvals[id] = approval
    demoSetAgentStatus(project, listOf(statusEntry(id, "Waiting", 30)), keepingOthers = true)
}

/** [next], unless the tab closed or its turn was stopped meanwhile. */
internal fun DemoServer.demoGoesOn(id: String, after: Double, next: () -> Unit) {
    val stops = demoTerminal(id)?.stops
    after(after) {
        val term = demoTerminal(id) ?: return@after
        if (stops == null || term.stops == stops) next()
    }
}
