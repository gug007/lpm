package cx.lpm.mobile.core.demo

// Wire-frame builders: turn the structured world into the payloads the phone decodes.
// Shared by every domain handler so the mapping lives in one place.

/** A service as [p] runs it: on its copy's own port, with the config's beside it when that moved it. */
internal fun DemoWorld.serviceDict(s: DemoWorld.Svc, p: DemoWorld.Project): Dict {
    val port = movedPort(s.port, p)
    val d = mutableMapOf<String, Any?>(
        "name" to s.name,
        "cmd" to s.cmd,
        "port" to port,
        "restart" to restartsOnCrash(p.name, s.name)
    )
    if (port != s.port) d["configPort"] = s.port
    return d
}

/** A started service, saying how it ended once its command did. */
internal fun DemoWorld.startedServiceDict(s: DemoWorld.Svc, p: DemoWorld.Project): Dict {
    if (!s.exited) return serviceDict(s, p)
    val d = serviceDict(s, p) + mapOf("exited" to true, "exitCode" to s.exitCode)
    return when {
        s.gaveUp -> d + mapOf("gaveUpAfter" to RESTART_TRIES)

        s.restartAt != null -> d + mapOf(
            "restarting" to mapOf(
                "at" to s.restartAt,
                "wait" to restartWait(s.tries),
                "try" to s.tries + 1,
                "of" to RESTART_TRIES
            )
        )

        else -> d
    }
}

internal fun DemoWorld.restartsOnCrash(project: String, service: String): Boolean {
    val written = serviceExtras["$project\n$service"]
        ?: serviceExtras["${originalName(project)}\n$service"]
    return written?.get("restart") == "on-crash"
}

internal fun statusDict(s: DemoWorld.Status): Dict {
    val d = mutableMapOf<String, Any?>(
        "key" to s.key,
        "value" to s.value,
        "priority" to s.priority,
        "timestamp" to s.timestamp,
        "paneID" to s.paneID
    )
    if (s.turnStart > 0) d["turnStart"] = s.turnStart
    if (s.endedAt > 0) d["endedAt"] = s.endedAt
    if (s.seenAt > 0) d["seenAt"] = s.seenAt
    return d
}

internal fun DemoWorld.projectDict(p: DemoWorld.Project): Dict {
    val d = mutableMapOf<String, Any?>(
        "name" to p.name,
        "label" to p.label,
        "running" to p.running,
        "isRemote" to p.isRemote,
        "parentName" to p.parentName,
        "worktree" to p.worktree,
        "statusEntries" to p.status.map(::statusDict),
        "seenEntries" to p.seen.map(::statusDict),
        "scheduledPanes" to p.scheduled,
        "services" to p.services.filter { it.running }.map { startedServiceDict(it, p) },
        "allServices" to p.services.map { serviceDict(it, p) },
        "profiles" to p.profiles.map { mapOf("name" to it.name, "services" to it.services) },
        "activeProfile" to p.activeProfile,
        "actions" to p.actions,
        "zones" to p.zones
    )
    if (p.lastProfile.isNotEmpty()) d["lastProfile"] = p.lastProfile
    if (p.about.isNotEmpty()) d["about"] = p.about
    p.sshHost?.let { d["sshHost"] = it }
    p.setup?.let { d["setup"] = it }
    p.unfinishedSync?.let { d["unfinishedSync"] = it }
    p.workStatus?.let { d["workStatus"] = it }
    p.autoPull?.let { d["autoPull"] = it }
    p.claudeAccount?.let { d["claudeAccount"] = it }
    p.claudeAccounts?.let { d["claudeAccounts"] = it }
    p.codexAccount?.let { d["codexAccount"] = it }
    portShift(p)?.let { shift ->
        d["copyPorts"] = shift.step
        if (shift.offset > 0) d["portOffset"] = shift.offset
    }
    return d
}

internal fun DemoWorld.projectsPayload(): Dict {
    // The palette a Mac starts with, plus one the demo user added.
    val palette = defaultWorkStatusPalette + CustomWorkStatus(label = "QA", emoji = "🧪")
    return mapOf(
        "t" to "projects",
        "projects" to projects.map { projectDict(it) },
        "workStatuses" to palette.map {
            mapOf("label" to it.label, "emoji" to it.emoji, "withNote" to it.withNote)
        },
        "workStatusOrder" to emptyList<String>(),
        "autoPullMode" to "all",
        "seenAgentsShown" to 3,
        "keepFinishedAgents" to true,
        "videoQuality" to "normal"
    )
}

internal fun DemoWorld.sidebarPayload(): Dict = mapOf(
    "t" to "sidebar",
    "order" to sidebarOrder.toList(),
    "groups" to folders.map {
        mapOf(
            "id" to it.id,
            "name" to it.name,
            "collapsed" to it.collapsed,
            "members" to it.members
        )
    },
    "pins" to pins.toList()
)

internal fun DemoWorld.statusPayload(project: String): Dict {
    val p = project(project)
    return mapOf(
        "t" to "status",
        "project" to project,
        "status" to p?.status.orEmpty().map(::statusDict),
        "seen" to p?.seen.orEmpty().map(::statusDict),
        "scheduledPanes" to p?.scheduled.orEmpty()
    )
}

internal fun terminalDict(t: DemoWorld.Terminal): Dict {
    val agent = t.cli == "claude"
    return buildMap {
        put("id", t.id)
        put("tabKey", t.tabKey ?: t.id)
        put("label", t.label)
        put("project", t.project)
        put("cols", t.cols)
        put("rows", t.rows)
        put("remote", t.remote)
        put("pinned", t.pinned)
        put("emoji", t.emoji)
        put("cli", t.cli)
        put("canFork", agent)
        put("canForkCopy", agent && !t.remote)
        put("canContinueIn", t.cli in CONVERSATIONAL && !t.remote)
        put("canTitle", agent && t.label != DemoWorld.CONVERSATION_TITLE)
        put("closesWhenDone", t.closesWhenDone)
        put("canSwitchAccount", agent && !t.remote)
        if (t.action.isNotEmpty()) put("action", t.action)
        if (agent && !t.remote) put("claudeAccount", t.claudeAccount)
        t.switchingTo?.let { put("switchingTo", it) }
        t.switchedFrom?.let { put("switchedFrom", it) }
        t.limitStop?.let { put("limitStop", it) }
        t.fork?.let { put("fork", it) }
    }
}

/**
 * [t]'s fork marks while the tabs in [open] are: a closed fork takes its mark with it, and a
 * closed original leaves its fork no way back to it.
 */
internal fun forkMarks(t: DemoWorld.Terminal, open: Set<String>): List<Dict> =
    t.forks.mapNotNull { mark ->
        val tab = mark["tab"] as? String
        when {
            tab == null || tab in open -> mark
            mark["kind"] == "into" -> null
            else -> mark - "tab"
        }
    }

internal fun DemoWorld.terminalsPayload(project: String): Dict {
    val list = terminals[project] ?: emptyList()
    val open = list.map { it.id }.toSet()
    return mapOf(
        "t" to "terminals",
        "project" to project,
        "terminals" to list.map { t ->
            val marks = forkMarks(t, open)
            buildMap {
                putAll(terminalDict(t))
                ranDict(t)?.let { put("ran", it) }
                if (marks.isNotEmpty()) put("forks", marks)
            }
        }
    )
}

internal fun gitFileDict(f: DemoWorld.GitFile): Dict =
    mapOf("path" to f.path, "status" to f.status, "staged" to f.staged, "stamp" to f.stamp)

internal fun DemoWorld.gitSnapshotPayload(project: String): Dict {
    val r = git[project] ?: return mapOf(
        "t" to "git",
        "project" to project,
        "ok" to true,
        "isRepo" to false
    )
    if (r.unreadable) {
        return mapOf(
            "t" to "git",
            "project" to project,
            "ok" to true,
            "isRepo" to false,
            "unreadable" to true
        )
    }
    val d = mutableMapOf<String, Any?>(
        "t" to "git",
        "project" to project,
        "ok" to true,
        "isRepo" to r.isRepo,
        "branch" to r.branch,
        "detached" to r.detached,
        "hasUpstream" to r.hasUpstream,
        "ahead" to r.ahead,
        "behind" to r.behind,
        "defaultBranch" to r.defaultBranch,
        "ghCli" to r.ghCli,
        "canReviewPrs" to r.ghCli,
        "files" to r.files.map(::gitFileDict)
    )
    r.autoPulled?.let { d["autoPulled"] = it }
    r.issueByBranch[r.branch]?.let { d["issue"] = it }
    r.merge?.let { d["merge"] = gitMergeDict(it) }
    onlyHere(project, r)?.let { d["onlyHere"] = it }
    if (r.hasUpstream && !r.detached && r.branch != r.defaultBranch) {
        d["ownCommits"] = (r.pushedByBranch[r.branch] ?: 0) + r.ahead
    }
    return d
}

private fun liveRunDict(j: DemoWorld.Job, project: String): Dict {
    val o = mutableMapOf<String, Any?>("project" to project)
    j.runningSince?.let { o["since"] = it }
    if (j.runKind == "prompt" && j.agent == "claude") o["takeOverIn"] = project
    if (j.liveStartedBy.isNotEmpty()) o["startedBy"] = j.liveStartedBy
    j.liveFollows?.let { o["follows"] = it }
    if (j.liveQuestion.isNotEmpty()) o["question"] = j.liveQuestion
    return o
}

internal fun DemoWorld.jobDict(j: DemoWorld.Job): Dict {
    val schedule = mutableMapOf<String, Any?>("mode" to j.scheduleMode)
    when (j.scheduleMode) {
        "interval" -> {
            schedule["everySecs"] = j.everySecs
            if (j.everyMaxSecs > j.everySecs) schedule["everyMaxSecs"] = j.everyMaxSecs
        }

        "manual" -> Unit

        else -> {
            schedule["atMinutes"] = j.atMinutes
            schedule["days"] = j.days
            j.untilMinutes?.let { schedule["untilMinutes"] = it }
            if (j.times > 1) schedule["times"] = j.times
            if (j.pickDays > 0) schedule["pickDays"] = j.pickDays
        }
    }
    val o = mutableMapOf<String, Any?>(
        "id" to j.id,
        "project" to j.project,
        "valid" to true,
        "source" to j.source,
        "error" to "",
        "label" to j.label,
        "emoji" to j.emoji,
        "enabled" to j.enabled,
        "duplicate" to j.duplicate,
        "runKind" to j.runKind,
        "description" to j.summary,
        "schedule" to schedule,
        "lastResult" to j.lastResult,
        "running" to j.running,
        "agent" to j.agent,
        "model" to j.model,
        "effort" to j.effort
    )
    j.lastRunAt?.let { o["lastRunAt"] = it }
    j.history.lastOrNull()?.let { last ->
        val note = last.output.trimmingWhitespacesAndNewlines()
        if (note.isNotEmpty()) o["lastNote"] = note.graphemePrefix(LAST_NOTE_MAX)
        last.durationSecs?.let { o["lastDurationSecs"] = it }
    }
    j.nextFireAt?.let { o["nextFireAt"] = it }
    if (j.enabled) j.skips?.let { o["skips"] = it }
    j.runningSince?.let { o["runningSince"] = it }
    if (j.running && j.runKind == "prompt" && j.agent == "claude") o["takeOverIn"] = j.project
    val targets = jobTargets(j)
    if (j.running) o["liveRuns"] = targets.map { liveRunDict(j, it) }
    if (j.source == "global") {
        val standalone = targets == listOf("")
        o["targets"] = if (standalone) emptyList() else targets
        o["standalone"] = standalone
    }
    jobsPause?.let { pause ->
        o["paused"] = pause.until?.let { mapOf("until" to it) } ?: emptyMap<String, Any?>()
    }
    o["holds"] = emptyList<Dict>()
    jobMemory(j)?.let { o["memory"] = it }
    o["unread"] = jobUnreadCount(j)
    openAsk(j)?.let { o["ask"] = it }
    return o
}

/** The session the job's runs share, and when one last saved it in each project. */
private fun DemoWorld.jobMemory(j: DemoWorld.Job): Dict? {
    val run = (j.body["run"] as? Map<*, *>)?.takeIf { it["prompt"] != null && it["memory"] == true }
        ?: return null
    val session = "job-${j.id}"
    val saved = jobTargets(j).mapNotNull { project ->
        val docs = memoryDocs[originalName(project)].orEmpty()
        docs.firstOrNull { it.name == session }?.let {
            mapOf("project" to project, "at" to it.updatedAt)
        }
    }
    return mapOf("session" to session, "saved" to saved)
}

/** The question the job is waiting on, as its row carries it: with the project it waits in and the run that asked. */
internal fun DemoWorld.openAsk(j: DemoWorld.Job): Dict? {
    for (run in j.history.asReversed()) {
        val ask = run.asks.firstOrNull { it.string("status") == "open" } ?: continue
        return ask + mapOf("project" to jobTargets(j)[0], "at" to run.at)
    }
    return null
}

/**
 * Runs that landed since the automation was last read. Mirrors the Mac: quiet checks
 * and skips leave nothing to read, so they never count.
 */
internal fun jobUnreadCount(j: DemoWorld.Job): Int =
    j.history.count { it.at > j.seenAt && it.result in readableResults }

internal val readableResults =
    setOf("completed", "found-work", "error", "timed-out", "context-full")

internal fun DemoWorld.jobsPayload(): Dict = mapOf(
    "t" to "jobs",
    "ok" to true,
    "jobs" to jobs.map(::jobDict),
    "defaultAgent" to "claude"
)

internal fun jobRunDict(r: DemoWorld.JobRun, seenAt: Long = 0): Dict {
    val o = mutableMapOf<String, Any?>("at" to r.at, "result" to r.result)
    if (r.at > seenAt && r.result in readableResults) o["unread"] = true
    if (r.count > 1) o["count"] = r.count
    if (r.copy.isNotEmpty()) o["copy"] = r.copy
    if (r.output.isNotEmpty()) o["output"] = r.output
    r.durationSecs?.let { o["durationSecs"] = it }
    r.costUsd?.let { o["costUsd"] = it }
    if (r.session.isNotEmpty()) o["session"] = r.session
    if (r.resumed.isNotEmpty()) o["resumed"] = r.resumed
    r.follows?.let { o["follows"] = it }
    if (r.question.isNotEmpty()) o["question"] = r.question
    if (r.asks.isNotEmpty()) o["asks"] = r.asks
    if (r.answerTo.isNotEmpty()) o["answerTo"] = r.answerTo
    if (r.startedBy.isNotEmpty()) o["startedBy"] = r.startedBy
    r.failedCheck?.let {
        o["verified"] = false
        o["verifyCommand"] = it.command
        o["verifyExitCode"] = it.exitCode
        o["verifyOutput"] = it.said
    }
    return o
}

/** The Mac caps what a run says about itself at 400 characters. */
private const val LAST_NOTE_MAX = 400
