package cx.lpm.mobile.core.demo

/*
 * Demo "Tell Me When It Finishes" (iOS `DemoTellWhen`): a command typed or run by an
 * action holds its plain terminal for a while, as termrun.rs sees one do, and the phone
 * is told when the one it asked about ends, as tell_when.rs words it.
 */

/** How long the sample tests take: long enough to ask about them and leave. */
internal const val DEMO_TEST_SECONDS = 20.0

internal fun DemoServer.registerTellWhenHandlers() {
    register("tellWhen") { o ->
        val reply = demoTellWhen(o)
        pushAfter(0.2, reply)
        pushTellWhens()
    }
    register("tellWhenCancel") { o ->
        val id = waitId(o) ?: return@register
        world.tellWhenWaits.removeAll { waitId(it) == id }
        pushAfter(0.2, mapOf("t" to "tellWhenCancel", "ok" to true))
        pushTellWhens()
    }
    register("tellWhenList") { pushTellWhens() }
}

/** The terminal a wait is about, or the background run. */
private fun waitId(o: Dict): String? = listOf("terminal", "runId").firstNotNullOfOrNull { key ->
    o.string(key)?.takeIf { it.isNotEmpty() }
}

private fun DemoServer.demoTellWhen(o: Dict): Dict {
    val id = waitId(o).orEmpty()
    val target = if (o["runId"] == null) "terminal" else "runId"
    val reply = mapOf("t" to "tellWhen", target to id)
    var name = o.string("label").orEmpty()
    val over: String?
    if (target == "runId") {
        val run = world.backgroundRuns.firstOrNull { it.runId == id }
            ?: return reply + mapOf("ok" to false, "error" to "That action is already over.")
        if (name.isEmpty()) name = run.label
        over = demoNews(run, name)
        if (over == null) {
            val left = run.startedRef + run.duration - nowInterval()
            after(maxOf(0.0, left) + 0.1) { demoTellRun(id) }
        }
    } else {
        val run = world.terminalRuns[id]?.takeIf { it.run == o.string("run") }
            ?: return reply + mapOf("ok" to false, "error" to "That command is already over.")
        name = run.name
        over = run.over
    }
    if (over != null) return reply + mapOf("ok" to true, "over" to true, "body" to over)
    world.tellWhenWaits.removeAll { waitId(it) == id }
    world.tellWhenWaits.add(
        mapOf("project" to o.string("project").orEmpty(), "name" to name, target to id)
    )
    return reply + mapOf("ok" to true)
}

private fun DemoServer.pushTellWhens() {
    pushAfter(0.2) { mapOf("t" to "tellWhens", "waits" to world.tellWhenWaits.toList()) }
}

internal fun DemoServer.pushTerminalRun(id: String) {
    val run = world.terminalRuns[id]?.takeIf { it.over == null }?.let {
        mapOf("run" to it.run, "name" to it.name, "startedAt" to it.startedAt)
    }
    push(mapOf("t" to "terminalRun", "id" to id, "run" to run))
}

/** Whether a command holds the terminal. */
internal fun DemoServer.demoRunsCommand(id: String): Boolean =
    world.terminalRuns[id]?.let { it.over == null } ?: false

/**
 * Run a command in a plain terminal: what it prints first, then the rest and the prompt
 * after [seconds].
 */
internal fun DemoServer.demoRunCommand(
    id: String,
    cmd: String,
    seconds: Double,
    output: String,
    first: String = ""
) {
    world.terminalRunSeq += 1
    val run = "demo-${world.terminalRunSeq}"
    val name = cmd.swiftSplit(' ').takeWhile { !it.startsWith("-") }.take(NAME_WORDS)
        .joinToString(" ")
    world.terminalRuns[id] = DemoWorld.TerminalRun(run, name, nowMillis(), line = cmd)
    pushTerminalRun(id)
    pushTabCommand(id)
    if (first.isNotEmpty()) emit(id, first)
    after(seconds) {
        if (world.terminalRuns[id]?.run != run || !demoRunsCommand(id)) return@after
        demoWriteToTerminal(id = id, text = output)
        demoEndCommand(id, "succeeded", code = 0)
    }
}

/** An action's command. An agent's isn't one to tell the end of: it says so itself. */
internal fun DemoServer.demoRunActionCommand(id: String, cmd: String, project: String) {
    val output = commandOutput(cmd, project)
    if (agentCommand(cmd, demoAgentOptions.mapNotNull { it["id"] as? String }) != null) {
        after(1.0) { demoWriteToTerminal(id = id, text = output) }
        return
    }
    val seconds = if ("test" in cmd.lowercase()) DEMO_TEST_SECONDS else 1.0
    demoRunCommand(id, cmd, seconds = seconds, output = output)
}

/** Ctrl-C. */
internal fun DemoServer.demoInterruptCommand(id: String) {
    val term = demoTerminal(id) ?: return
    emit(id, "^C\r\n" + shellPrompt(term.project))
    demoEndCommand(id, "was stopped", code = 130)
}

/** Its tab's row says what runs in it. */
private fun DemoServer.pushTabCommand(id: String) {
    val term = demoTerminal(id) ?: return
    push(world.terminalsPayload(term.project))
}

private fun DemoServer.demoEndCommand(id: String, how: String, code: Int) {
    val run = world.terminalRuns[id] ?: return
    val term = demoTerminal(id) ?: return
    val at = nowMillis()
    val body = demoTold(run.name, how, seconds = (at - run.startedAt) / 1000)
    run.over = body
    run.end = code to at
    pushTerminalRun(id)
    pushTabCommand(id)
    demoTell(id, project = term.project, body = body, terminal = true)
}

/** The tab was closed or the action stopped from this phone, which needs no telling. */
internal fun DemoServer.demoForgetCommand(id: String) {
    world.terminalRuns.remove(id)
    if (world.tellWhenWaits.removeAll { waitId(it) == id }) pushTellWhens()
}

/** A background run's end, if it's still waited on. */
private fun DemoServer.demoTellRun(runId: String) {
    val wait = world.tellWhenWaits.firstOrNull { it.string("runId") == runId } ?: return
    val run = world.backgroundRuns.firstOrNull { it.runId == runId } ?: return
    val body = demoNews(run, name = wait.string("name").orEmpty()) ?: return
    demoTell(runId, project = run.project, body = body, terminal = false)
}

private fun DemoServer.demoNews(run: DemoWorld.BgRun, name: String): String? {
    run.cancelledAt?.let {
        return demoTold(name, "was stopped", seconds = (it - run.startedRef).toLong())
    }
    if (nowInterval() - run.startedRef < run.duration) return null
    val seconds = run.duration.toLong()
    return if (run.testsFailed) {
        demoTold(name, "failed", seconds, why = ": exit code 1")
    } else {
        demoTold(name, "succeeded", seconds)
    }
}

private fun DemoServer.demoTell(id: String, project: String, body: String, terminal: Boolean) {
    if (!world.tellWhenWaits.removeAll { waitId(it) == id }) return
    push(mapOf("t" to "tellWhens", "waits" to world.tellWhenWaits.toList()))
    push(
        mapOf(
            "t" to "tellWhenDone",
            "project" to project,
            "title" to (world.project(project)?.label ?: project),
            "body" to body,
            "ts" to nowMillis(),
            "tab" to terminal,
            (if (terminal) "terminal" else "runId") to id
        )
    )
}

private fun demoTold(name: String, how: String, seconds: Long, why: String = ""): String {
    if (seconds <= 0) return "$name $how$why."
    val rest = if (seconds % 60 == 0L) "" else " ${seconds % 60}s"
    val took = if (seconds < 60) "${seconds}s" else "${seconds / 60}m$rest"
    return "$name $how after $took$why."
}

private const val NAME_WORDS = 3

/** What a tab's entry says of its command. */
internal fun DemoWorld.ranDict(t: DemoWorld.Terminal): Dict? {
    val run = terminalRuns[t.id]?.takeIf { t.cli.isEmpty() } ?: return null
    val line = if (t.label == run.name) "" else run.line
    return run.end?.let { (code, at) -> mapOf("line" to line, "code" to code, "at" to at) }
        ?: mapOf("line" to line, "since" to run.startedAt)
}
