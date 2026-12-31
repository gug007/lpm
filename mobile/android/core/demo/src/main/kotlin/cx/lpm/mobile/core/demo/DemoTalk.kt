package cx.lpm.mobile.core.demo

import java.time.Instant
import java.time.ZoneId

/*
 * Demo answers for the Talk button (iOS `DemoTalk`): a plan read off the sentence's own
 * words, with no AI behind it, and a run that does what the plan says through the
 * demo's own handlers (`duplicate`, `newTerminal`, `in`, `start`, `stop`,
 * `toggleService`, `runAction`, `saveJob`).
 */

internal fun DemoServer.registerTalkHandlers() {
    register("talkPlan") { o ->
        val text = o.string("text").orEmpty().trimmingWhitespacesAndNewlines()
        val focus = o.dict("focus")?.string("project").orEmpty()
        val reply =
            demoTalkReply(text, o.strings("can").orEmpty().toSet(), focus, o.dict("current"))
        pushAfter(1.2, reply + mapOf("t" to "talkPlan", "reqId" to o["reqId"]))
    }
    register("talkRun") { o ->
        val plan = o.dict("plan") ?: emptyMap()
        val parts = if (plan.string("kind") ==
            "parts"
        ) {
            plan.dicts("parts").orEmpty()
        } else {
            listOf(plan)
        }
        val reply = mapOf("t" to "talkRun", "reqId" to o["reqId"])
        val refusal = parts.firstNotNullOfOrNull { talkRefusal(it) }
        if (refusal != null) {
            push(reply + mapOf("ok" to false, "error" to refusal))
            return@register
        }
        push(reply + ("ok" to true))
        parts.forEach { runTalkPart(it) }
    }
}

private fun DemoServer.runTalkPart(plan: Dict) {
    when (plan.string("kind") ?: "agent") {
        "steps" -> runTalkSteps(plan.dicts("steps").orEmpty())
        "send" -> sendTalkPrompt(plan)
        else -> if (plan.string("when") == "at") saveTalkAutomation(plan) else startTalkAgent(plan)
    }
}

// MARK: the plan

internal val DemoServer.demoTalkTabs: List<Dict>
    get() = world.terminals.keys.sorted().flatMap {
        world.terminals[it].orEmpty()
    }.filter { it.cli.isNotEmpty() }.map {
        mapOf(
            "key" to (it.tabKey ?: it.id),
            "project" to it.project,
            "label" to it.label,
            "agent" to it.cli
        )
    }

/**
 * One sentence, one plan. "here" and "this project" mean the project the phone has open
 * when the sentence names none.
 */
internal fun DemoServer.demoTalkPlan(text: String, focus: String = ""): Dict {
    val words = text.lowercase()
    if (text.isEmpty()) {
        return mapOf(
            "ok" to false,
            "unsupported" to false,
            "error" to "Say or type what to do first."
        )
    }
    if (words.contains("delete")) {
        return mapOf(
            "ok" to false,
            "unsupported" to true,
            "error" to "A plan can't delete projects."
        )
    }
    val here = if (demoTalkHasWord(words, "here") || words.contains("this project")) {
        world.projects.firstOrNull { it.name == focus }
    } else {
        null
    }
    val named = world.projects.firstOrNull { words.contains(it.name.lowercase()) } ?: here
    val tabs = demoTalkTabs
    val plan = demoTalkBlankPlan.toMutableMap()
    plan["prompt"] = text
    val steps = named?.let { demoTalkSteps(words, it) }
    val tab = named?.let { n -> tabs.firstOrNull { it["project"] == n.name } }
    if (named != null && steps != null) {
        plan["kind"] = "steps"
        plan["prompt"] = ""
        plan["steps"] = steps
    } else if (named != null && (words.contains("tell") || words.contains(" agent")) &&
        tab != null
    ) {
        plan["kind"] = "send"
        plan["project"] = named.name
        plan["agent"] = tab["agent"]
        plan["tab"] = tab["key"]
        if (words.contains("when it's done") || words.contains("when done") ||
            words.contains("after")
        ) {
            plan["when"] = "done"
        }
    } else {
        val place = when {
            words.contains("worktree") -> "worktree"
            words.contains("duplicate") || words.contains("copy") -> "copy"
            else -> "here"
        }
        plan["where"] = place
        plan["agent"] = when {
            words.contains("codex") -> "codex"
            words.contains("gemini") -> "gemini"
            else -> "claude"
        }
        plan["project"] = named?.name.orEmpty()
        plan["label"] = if (place == "here") "" else "talk"
        plan.putAll(demoTalkTiming(words, nowMillis(), clock.zone))
    }
    val originals = world.projects.filter { it.parentName.isEmpty() }.map { it.name }
    val candidates = if (plan["kind"] == "agent" &&
        named == null
    ) {
        originals.take(2)
    } else {
        emptyList()
    }
    return mapOf("ok" to true, "plan" to plan, "tabs" to tabs, "candidates" to candidates)
}

internal val demoTalkBlankPlan: Dict = mapOf(
    "kind" to "agent", "project" to "", "where" to "here", "agent" to "", "prompt" to "",
    "label" to "", "tab" to "", "when" to "now", "at" to 0L, "repeat" to "",
    "steps" to emptyList<Dict>()
)

/** "start web in saas-app", "run Deploy preview in saas-app". */
private fun demoTalkSteps(words: String, project: DemoWorld.Project): List<Dict>? {
    val action = project.actions.firstOrNull {
        val label = it.string("label").orEmpty().lowercase()
        label.isNotEmpty() && words.contains(label)
    }
    if (words.startsWith("run ") && action != null) {
        return listOf(
            mapOf(
                "do" to "action",
                "project" to project.name,
                "services" to emptyList<String>(),
                "action" to action.string("name").orEmpty(),
                "label" to action.string("label").orEmpty(),
                "cmd" to action.string("cmd").orEmpty(),
                "page" to (action.string("type") == "app")
            )
        )
    }
    val verb =
        listOf("restart", "start", "stop").firstOrNull { words.startsWith("$it ") } ?: return null
    val services = project.services.map { it.name }.filter { words.contains(it.lowercase()) }
    return listOf(
        mapOf(
            "do" to verb,
            "project" to project.name,
            "services" to services,
            "action" to "",
            "label" to ""
        )
    )
}

/** "tonight", "tomorrow", "every day", "weekdays", "every week". */
internal fun demoTalkTiming(words: String, nowMs: Long, zone: ZoneId): Dict {
    val repeat = when {
        words.contains("weekday") -> "weekdays"

        words.contains(
            "every day"
        ) || words.contains("every morning") || words.contains("daily") -> "daily"

        words.contains("every week") || words.contains("every monday") -> "weekly"

        else -> ""
    }
    val tonight = words.contains("tonight")
    val tomorrow = words.contains("tomorrow")
    if (repeat.isEmpty() && !tonight && !tomorrow) return emptyMap()
    val now = Instant.ofEpochMilli(nowMs).atZone(zone)
    var at = now.withHour(if (tonight) 22 else 9).withMinute(0).withSecond(0).withNano(0)
    if (tomorrow || !at.isAfter(now)) at = at.plusDays(1)
    return mapOf("when" to "at", "at" to at.toInstant().toEpochMilli(), "repeat" to repeat)
}

// MARK: the run

/** Why the demo Mac won't run a plan, null when it will. */
private fun DemoServer.talkRefusal(plan: Dict): String? {
    val prompt = plan.string("prompt").orEmpty().trimmingWhitespacesAndNewlines()
    return when (plan.string("kind") ?: "agent") {
        "steps" -> {
            val steps = plan.dicts("steps").orEmpty()
            when {
                steps.isEmpty() -> "The plan has no steps to run."

                steps.any { world.project(it.string("project").orEmpty()) == null } ->
                    "That project isn't available."

                else -> null
            }
        }

        "send" -> when {
            demoTalkTerminal(
                plan.string("tab").orEmpty()
            ) == null -> "That agent's tab isn't open anymore."

            prompt.isEmpty() -> "There's no prompt to send."

            else -> null
        }

        else -> when {
            world.project(
                plan.string("project").orEmpty()
            ) == null -> "That project isn't available."

            prompt.isEmpty() -> "There's no prompt to send."

            demoAgentOptions.none { it.string("id") == plan.string("agent") } ->
                "That agent isn't available on this Mac."

            else -> null
        }
    }
}

private fun DemoServer.demoTalkTerminal(key: String): DemoWorld.Terminal? =
    world.terminals.values.flatten().firstOrNull { (it.tabKey ?: it.id) == key }

private fun DemoServer.startTalkAgent(plan: Dict) {
    val project = plan.string("project").orEmpty()
    val place = plan.string("where").orEmpty()
    val tab = mapOf(
        "agent" to plan.string("agent").orEmpty(),
        "prompt" to plan.string("prompt").orEmpty().trimmingWhitespacesAndNewlines()
    )
    if (place != "copy" && place != "worktree") {
        openTalkTab(tab, project)
        return
    }
    val label = plan.string("label").orEmpty().trimmingWhitespacesAndNewlines()
    after(0.7) {
        val copy = duplicateName(project, label)
        createDuplicate(
            source = project,
            copyName = copy,
            label = label,
            excludeUncommitted = world.duplicateExcludeUncommitted,
            pullLatest = world.duplicatePullLatest,
            groupName = null,
            runCmd = ""
        )
        val index = world.projectIndex(copy) ?: return@after
        world.projects[index].worktree = place == "worktree"
        push(mapOf("t" to "projects-changed"))
        openTalkTab(tab, copy)
    }
}

private fun DemoServer.openTalkTab(tab: Dict, project: String) {
    demoOpenTab(tab, project)
    push(world.terminalsPayload(project))
}

/**
 * Typed into the tab as the phone's composer would, at once or after the agent's turn;
 * a later time waits in Send later, which the demo only keeps.
 */
private fun DemoServer.sendTalkPrompt(plan: Dict) {
    if (plan.string("when") == "at") return
    val terminal = demoTalkTerminal(plan.string("tab").orEmpty()) ?: return
    val prompt = plan.string("prompt").orEmpty().trimmingWhitespacesAndNewlines()
    after(if (plan.string("when") == "done") 1.5 else 0.3) {
        receive(encodeJson(mapOf("t" to "in", "id" to terminal.id, "d" to "$prompt\r")))
    }
}

private fun DemoServer.runTalkSteps(steps: List<Dict>) {
    steps.forEachIndexed { i, step -> after(i * 1.8) { runTalkStep(step) } }
}

private fun DemoServer.runTalkStep(step: Dict) {
    val project = step.string("project").orEmpty()
    val verb = step.string("do").orEmpty()
    if (verb == "action") {
        receive(
            encodeJson(
                mapOf(
                    "t" to "runAction",
                    "project" to project,
                    "action" to step.string("action").orEmpty()
                )
            )
        )
        return
    }
    val services = step.strings("services").orEmpty()
    val p = world.project(project)
    if (services.isEmpty() || p == null) {
        if (verb != "start") receive(encodeJson(mapOf("t" to "stop", "name" to project)))
        if (verb != "stop") {
            after(if (verb == "restart") 1.2 else 0.0) {
                receive(encodeJson(mapOf("t" to "start", "name" to project)))
            }
        }
        return
    }
    for (name in services) {
        val running =
            p.services.firstOrNull { it.name == name }?.let { it.running && !it.exited } ?: false
        val toggles = when {
            verb == "restart" -> if (running) 2 else 1
            (verb == "start") != running -> 1
            else -> 0
        }
        repeat(toggles) { n ->
            after(n * 1.2) {
                receive(
                    encodeJson(
                        mapOf(
                            "t" to "toggleService",
                            "name" to project,
                            "service" to name
                        )
                    )
                )
            }
        }
    }
}

/** A timed new agent becomes an automation of its project, as on the Mac. */
private fun DemoServer.saveTalkAutomation(plan: Dict) {
    val project = plan.string("project").orEmpty()
    val at = Instant.ofEpochMilli(plan.long("at") ?: 0).atZone(clock.zone)
    val clock = "%02d:%02d".format(at.hour, at.minute)
    val weekday = listOf("mon", "tue", "wed", "thu", "fri", "sat", "sun")[at.dayOfWeek.value - 1]
    val schedule = mutableMapOf<String, Any?>("at" to clock)
    when (plan.string("repeat").orEmpty()) {
        "daily" -> Unit
        "weekdays" -> schedule["days"] = listOf("mon", "tue", "wed", "thu", "fri")
        "weekly" -> schedule["days"] = listOf(weekday)
        else -> schedule["days"] = listOf(at.toLocalDate().toString())
    }
    val prompt = plan.string("prompt").orEmpty().trimmingWhitespacesAndNewlines()
    val job = mutableMapOf<String, Any?>(
        "label" to prompt.take(40),
        "schedule" to schedule,
        "run" to mapOf("prompt" to prompt, "agent" to plan.string("agent").orEmpty())
    )
    val place = plan.string("where").orEmpty()
    if (place.isNotEmpty() && place != "here") {
        job["duplicate"] = if (place == "worktree") mapOf("mode" to "worktree") else true
    }
    val id = "talk-${nowMillis() / 1000}"
    receive(
        encodeJson(
            mapOf(
                "t" to "saveJob",
                "id" to id,
                "source" to "project",
                "project" to project,
                "job" to job
            )
        )
    )
}
