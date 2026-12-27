package cx.lpm.mobile.core.demo

/*
 * Plan First in Demo Mode: Claude puts up a plan for the task its tab was opened with and
 * waits for a yes. What it's told to change goes into the plan it puts up next (iOS
 * `DemoPlan.swift`).
 */

internal fun DemoServer.demoPutUpPlan(
    id: String,
    prompt: String,
    asked: List<String> = emptyList(),
    after: Double
) {
    demoGoesOn(id, after) {
        val plan = planFor(prompt, asked)
        demoConversationAdd(
            id,
            mapOf(
                "kind" to "tool",
                "what" to "other",
                "verb" to "Proposing a plan",
                "past" to PROPOSED,
                "subject" to "",
                "state" to "running",
                "plan" to plan
            ),
            name = "plan-${asked.size + 1}"
        )
        emit(
            id,
            "$TEXT_DOT ${BOLD}Plan$RESET\r\n\r\n  ${plan.replace("\n", "\r\n  ")}\r\n\r\n"
        )
        demoWaits(id, DemoApproval.Plan(prompt, asked))
    }
}

internal fun DemoServer.demoAnswerPlan(id: String, plan: DemoApproval.Plan, answer: DemoYes) {
    val name = "plan-${plan.asked.size + 1}"
    if (answer.option == "3" && !answer.approve) {
        demoConversationChange(id, name, answer.denied + ("verb" to PROPOSED))
        demoPutUpPlan(id, plan.prompt, plan.asked + answer.said, after = 1.5)
        return
    }
    updateTerminal(id) { it.mode = if (answer.option == "2") "default" else "acceptEdits" }
    demoConversationChange(id, name, mapOf("state" to "done", "verb" to PROPOSED))
    demoGoesOn(id, after = 1.1) { demoEndTurn(id, "I'll go by the plan, tests first.") }
}

private const val PROPOSED = "Proposed a plan"

private fun planFor(prompt: String, asked: List<String>): String {
    val steps = listOf(
        "Read the code it touches, and its tests",
        "Write tests for what it should do",
        "Make the change, behind the interface that's there",
        "Run the whole test suite"
    ) + asked
    return "# $prompt\n\n" +
        steps.withIndex().joinToString("\n") { (index, step) -> "${index + 1}. $step" } +
        "\n\n## What stays as it is\n\n- The public API and its defaults\n" +
        "- The database schema\n\n" +
        "## How I'll check it\n\n- Every test passes, the new ones too\n" +
        "- One run through it by hand"
}
