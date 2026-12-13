package cx.lpm.mobile.core.push.watch

import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TalkKind
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkTab
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.model.TalkWhen
import cx.lpm.mobile.core.model.whenText
import cx.lpm.mobile.core.watch.WatchStep

/**
 * How a Talk plan reads on the watch, from the lists the Mac sent: the projects, the
 * agents and the open tabs it names, worded as the plan sheet words them (iOS
 * `TalkWording`). Symbols go by their SF Symbol names, which the watch maps to its own.
 */
internal class WatchTalkWording(
    val projects: List<Project>,
    private val agents: List<AgentOption>,
    val tabs: List<TalkTab>
) {
    fun projectTitle(name: String): String =
        projects.firstOrNull { it.name == name }?.let { it.label.ifEmpty { it.name } } ?: name

    fun agentLabel(id: String): String = agents.firstOrNull { it.id == id }?.label ?: id

    /** A send plan's tab, as the desktop names it: its project, then its own name. */
    fun tabTitle(key: String): String {
        val tab = tabs.firstOrNull { it.key == key } ?: return "Which agent?"
        return "${projectTitle(tab.project)} · ${tab.label.ifEmpty { agentLabel(tab.agent) }}"
    }

    /** A step's project and what it acts on, as one line. */
    fun stepLine(step: TalkStep): String {
        val project = projectTitle(step.project)
        if (step.verb == TalkVerb.Action) return "${step.label.ifEmpty { step.action }} · $project"
        val services = step.services.ifEmpty { listOf("every service") }.joinToString(", ")
        return "$project · $services"
    }

    /** The line over Approve: what Approve will do when it isn't plain. */
    fun footnote(plan: TalkPlan): String = when {
        plan.kind == TalkKind.Agent && plan.whenRun == TalkWhen.At ->
            if (plan.project.isEmpty()) {
                "Saves an automation"
            } else {
                "Saves an automation in ${projectTitle(plan.project)}"
            }

        plan.kind == TalkKind.Send && plan.whenRun == TalkWhen.Done ->
            "Waits for the agent to finish its turn"

        plan.kind == TalkKind.Send && plan.whenRun == TalkWhen.At ->
            "Waits in Send later until then"

        else -> ""
    }

    /** The plan's rows as the sheet shows them; a project or agent no one named is missing. */
    fun steps(plan: TalkPlan, nowMs: Long): List<WatchStep> {
        val time = WatchStep("clock", plan.whenText(nowMs))
        return when (plan.kind) {
            TalkKind.Agent -> {
                val named = plan.project.isNotEmpty()
                val place = if (named) {
                    "${plan.placeTitle} ${projectTitle(plan.project)}"
                } else {
                    "Which project?"
                }
                listOf(
                    WatchStep("plus.square.on.square", place, missing = !named),
                    WatchStep("sparkle", "Start ${plan.startLine(agentLabel(plan.agent))}"),
                    time
                )
            }

            TalkKind.Send -> {
                val known = tabs.any { it.key == plan.tab }
                val send = if (known) "Send to ${tabTitle(plan.tab)}" else tabTitle(plan.tab)
                listOf(WatchStep("terminal", send, missing = !known), time)
            }

            TalkKind.Steps -> plan.steps.map {
                WatchStep(it.verb.symbol, "${it.verb.title} ${stepLine(it)}")
            }

            TalkKind.Parts -> plan.parts.flatMap { steps(it, nowMs) }
        }
    }

    /** What the plan does, as a symbol: an agent's spark, a message, or its first step. */
    fun icon(plan: TalkPlan): String = when (plan.kind) {
        TalkKind.Agent -> "sparkle"
        TalkKind.Send -> "paperplane"
        TalkKind.Steps -> plan.steps.firstOrNull()?.verb?.symbol ?: "bolt"
        TalkKind.Parts -> plan.parts.firstOrNull()?.let(::icon) ?: "bolt"
    }

    private val TalkVerb.symbol: String
        get() = when (this) {
            TalkVerb.Start -> "play"
            TalkVerb.Stop -> "stop"
            TalkVerb.Restart -> "arrow.clockwise"
            TalkVerb.Action -> "bolt"
        }
}
