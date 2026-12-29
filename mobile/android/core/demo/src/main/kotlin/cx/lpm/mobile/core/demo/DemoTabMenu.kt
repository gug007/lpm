package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.MAIN_LOGIN_NAME

/**
 * Right of the tab it came from, past the forks of it already there and after the pinned
 * tabs, where the desktop opens one.
 */
private fun forkPlace(tabs: List<DemoWorld.Terminal>, source: String): Int {
    val index = tabs.indexOfFirst { it.id == source }
    if (index < 0) return tabs.size
    val family = mutableSetOf(source)
    var at = maxOf(index + 1, tabs.count { it.pinned })
    while (at < tabs.size && tabs[at].forks.any { it["kind"] == "from" && it["tab"] in family }) {
        family += tabs[at].id
        at += 1
    }
    return at
}

/**
 * Demo handlers for the tab menu's fork / fork into copy / continue in another agent /
 * conversation title / close others, answered as the Mac answers them: an ack, then the
 * tabs again.
 */
internal fun DemoServer.registerTabMenuHandlers() {
    register("forkTerminal") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        push(mapOf("t" to "forkTerminal", "ok" to true))
        val source = forkableTerminal(project, id) ?: return@register
        val made = fork(source, project)
        val root = source.forkRoot ?: source.id
        made.forkRoot = root
        val forked = world.terminals[project].orEmpty().filter { it.forkRoot == root }
        made.fork = 1 + (forked.maxOfOrNull { it.fork ?: 0 } ?: 0)
        val now = nowMillis()
        made.forks = listOf(
            mapOf(
                "id" to "from",
                "kind" to "from",
                "label" to source.label,
                "at" to now,
                "tab" to source.id
            )
        )
        val into = buildMap<String, Any?> {
            put("id", made.id)
            put("kind", "into")
            put("label", made.label)
            put("at", now)
            put("tab", made.id)
            o.string("at")?.takeIf { it.isNotEmpty() }?.let { put("cut", it) }
        }
        source.forks = source.forks + into
        world.conversations[made.id] = forkedConversation(source.id, o.string("at")).toMutableList()
        val tabs = world.terminals.getOrPut(project) { mutableListOf() }
        tabs.add(forkPlace(tabs, source.id), made)
        push(world.terminalsPayload(project))
    }
    // A copy of the project, made the way Duplicate makes one, with the conversation
    // carried on in a tab there.
    register("forkTerminalCopy") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        push(mapOf("t" to "forkTerminalCopy", "ok" to true))
        val source = forkableTerminal(project, id) ?: return@register
        val copyName = uniqueProjectName(project)
        after(FORK_COPY_SECONDS) {
            createDuplicate(
                source = project,
                copyName = copyName,
                label = "",
                excludeUncommitted = false,
                pullLatest = false,
                groupName = null,
                runCmd = ""
            )
            world.terminals.getOrPut(copyName) { mutableListOf() }.add(fork(source, copyName))
            push(mapOf("t" to "projects-changed"))
        }
    }
    // The conversation saved to session memory, then carried on by another agent in a
    // new tab beside it.
    register("continueInAgent") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        val agent = o.string("agent") ?: return@register
        push(mapOf("t" to "continueInAgent", "ok" to true))
        val source = world.terminals[project]?.firstOrNull { it.id == id } ?: return@register
        if (source.cli !in CONVERSATIONAL || agent == source.cli) return@register
        val launch = mapOf("agent" to agent, "prompt" to handoffPrompt(project, source.cli, agent))
        val tab =
            demoAgentTerminal(launch, nextTerminalId(project).second, project) ?: return@register
        world.terminals.getOrPut(project) { mutableListOf() }.add(tab)
        push(world.terminalsPayload(project))
    }
    // The tab goes to the other project as it is, still running.
    register("moveTerminal") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        val to = o.string("to")?.takeIf { world.project(it) != null } ?: return@register
        push(mapOf("t" to "moveTerminal", "ok" to true))
        val list = world.terminals[project] ?: return@register
        val index = list.indexOfFirst { it.id == id }.takeIf { it >= 0 } ?: return@register
        val tab = list.removeAt(index).apply { this.project = to }
        world.terminals.getOrPut(to) { mutableListOf() }.add(tab)
        push(world.terminalsPayload(project))
        push(world.terminalsPayload(to))
    }
    register("titleTerminal") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        push(mapOf("t" to "titleTerminal", "ok" to true))
        val tab = world.terminals[project]?.firstOrNull { it.id == id && it.cli == "claude" }
            ?: return@register
        tab.label = DemoWorld.CONVERSATION_TITLE
        push(world.terminalsPayload(project))
    }
    // The conversation carries on in the same tab under a new id, covered while it
    // moves, as the Mac moves it.
    register("switchTerminalAccount") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        val account = o.string("account") ?: return@register
        push(mapOf("t" to "switchTerminalAccount", "ok" to true))
        val list = world.terminals[project] ?: return@register
        val index = list.indexOfFirst { it.id == id }
        val old = list.getOrNull(index)?.takeIf { it.cli == "claude" } ?: return@register
        val name = world.claude.accounts.firstOrNull { it.id == account && it.signedIn }
            ?.let { it.label.ifEmpty { MAIN_LOGIN_NAME } }
            ?: return@register
        val moved = old.copy(
            tabKey = old.tabKey ?: old.id,
            id = nextTerminalId(project).second,
            subscribed = false,
            claudeAccount = account,
            switchingTo = name,
            switchedFrom = id,
            limitStop = null
        )
        list[index] = moved
        push(world.terminalsPayload(project))
        val reporting = world.projectIndex(project)?.let { world.projects[it] }
        if (reporting != null && reporting.status.any { it.paneID == id }) {
            reporting.status =
                reporting.status.map { if (it.paneID == id) it.copy(paneID = moved.id) else it }
            push(mapOf("t" to "status-changed", "project" to project))
        }
        after(ACCOUNT_MOVE_SECONDS) {
            val tab = world.terminals[project]?.firstOrNull { it.id == moved.id } ?: return@after
            tab.switchingTo = null
            tab.switchedFrom = null
            push(world.terminalsPayload(project))
        }
    }
    // The limit bar put away, as its × does on the Mac.
    register("dismissLimitStop") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        push(mapOf("t" to "dismissLimitStop", "ok" to true))
        val tab = world.terminals[project]?.firstOrNull { it.id == id && it.limitStop != null }
            ?: return@register
        tab.limitStop = null
        push(world.terminalsPayload(project))
    }
    register("closeOtherTerminals") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        push(mapOf("t" to "closeOtherTerminals", "ok" to true))
        val list = world.terminals[project] ?: return@register
        val kept = list.firstOrNull { it.id == id } ?: return@register
        val closing = list.filter { it.id != id && !it.pinned }
        if (closing.isEmpty()) return@register
        if (o.bool("whenDone") == true) {
            for (t in closing) {
                if (demoBusy(project, t.id)) {
                    t.closesWhenDone = true
                } else {
                    demoCloseTerminal(project, t.id)
                }
            }
            push(world.terminalsPayload(project))
            return@register
        }
        val closed = closing.map { it.id }.toSet()
        list.removeAll { it.id in closed }
        closed.forEach { world.composerDrafts.remove(it) }
        if (kept.cli != "claude" && closing.any { it.cli == "claude" }) {
            demoSetAgentStatus(project = project, entries = emptyList())
        }
        push(world.terminalsPayload(project))
    }
    register("keepTerminal") { o ->
        val project = o.string("project") ?: return@register
        val id = o.string("id") ?: return@register
        updateTerminal(id) { it.closesWhenDone = false }
        push(mapOf("t" to "keepTerminal", "ok" to true))
        push(world.terminalsPayload(project))
    }
    // No Mac to bring forward: the sample's Show on succeeds quietly.
    register("revealTerminal") { push(mapOf("t" to "revealTerminal", "ok" to true)) }
}

internal fun DemoServer.demoBusy(project: String, id: String): Boolean =
    world.project(project)?.status.orEmpty().any {
        it.paneID == id && it.value in listOf("Running", "Waiting")
    }

internal fun DemoServer.demoCloseTerminal(project: String, id: String) {
    val wasAgent = demoTerminal(id)?.cli == "claude"
    world.terminals[project]?.removeAll { it.id == id }
    world.composerDrafts.remove(id)
    demoForgetCommand(id)
    demoDropSeenAgents(project = project, pane = id)
    if (wasAgent) demoSetAgentStatus(project = project, entries = emptyList())
}

/** The tabs that wait for their agent close a moment after it is done. */
internal fun DemoServer.demoCloseFinished(project: String) {
    for (t in world.terminals[project].orEmpty()) {
        if (!t.closesWhenDone || demoBusy(project, t.id)) continue
        after(CLOSE_FINISHED_SECONDS) {
            if (demoTerminal(t.id)?.closesWhenDone != true || demoBusy(project, t.id)) return@after
            demoCloseTerminal(project, t.id)
            push(world.terminalsPayload(project))
        }
    }
}

/** The first message the Mac starts the new agent with. */
private fun handoffPrompt(project: String, from: String, to: String): String {
    val session = "$project-handover"
    val skill = if (to == "claude") "/lpm-memory" else "\$lpm-memory"
    val name = if (from == "claude") "Claude Code" else "Codex"
    return "$skill $session This work was handed over from $name and saved to " +
        "~/.lpm/memory/$project/$session.md. Read it, then continue from its Current state and newest timeline entry."
}

private fun DemoServer.forkableTerminal(project: String, id: String): DemoWorld.Terminal? =
    world.terminals[project]?.firstOrNull { it.id == id && it.cli == "claude" }

/**
 * What a fork's conversation starts with: [source]'s, up to the end of the turn holding the
 * entry [at] when there is one.
 */
private fun DemoServer.forkedConversation(source: String, at: String?): List<Dict> {
    val items = world.conversations[source].orEmpty()
    val cut = items.indexOfFirst { it["id"] == at }
    if (at == null || cut < 0) return items.toList()
    val next = items.drop(cut + 1).indexOfFirst { it["kind"] == "prompt" }
    return items.take(if (next < 0) items.size else cut + 1 + next)
}

/**
 * A new tab carrying on [source]'s conversation: what it has said so far, and no
 * scripted session of its own to play again.
 */
private fun DemoServer.fork(source: DemoWorld.Terminal, project: String) = DemoWorld.Terminal(
    id = nextTerminalId(project).second,
    label = source.label,
    project = project,
    emoji = source.emoji,
    cli = source.cli,
    buffer = source.buffer,
    scriptStarted = true,
    scriptFinished = true
)

private const val FORK_COPY_SECONDS = 0.7
private const val ACCOUNT_MOVE_SECONDS = 1.2
private const val CLOSE_FINISHED_SECONDS = 3.0
