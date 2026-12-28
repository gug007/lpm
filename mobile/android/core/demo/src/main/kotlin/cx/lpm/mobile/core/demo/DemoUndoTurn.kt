package cx.lpm.mobile.core.demo

/*
 * Undoing an agent's turn in Demo Mode (`undoTurns`, `undoTurnPlan`, `undoTurn`,
 * `undoTurnRedo`), or one file of it (`undoFilePlan`, `undoFile`): the files it edited go
 * back to how the branch's last commit has them, as the Mac puts back what it saved as the
 * turn started, and the Undo brings them back. The desktop demo's commands/checkpoints.ts
 * (iOS DemoUndoTurn.swift).
 */

private const val TURN_GONE = "lpm no longer keeps the files from before this turn."
private const val TURN_BACK =
    "This turn's files are already back to how they were before it."
private const val FILE_BACK = "This file is already back to how it was before this turn."
private const val LISTED = 6

/**
 * The files a demo turn edited, under lpm's checkpoint of it. [prompt]: the turn's prompt
 * entry. [at]: when the turn started, epoch ms. [takenBack]: the files undone, one by one
 * or with the whole turn.
 */
internal data class TurnFiles(
    val terminal: String,
    val prompt: String,
    val at: Long,
    val edits: List<TurnEdit>,
    val takenBack: List<String> = emptyList()
) {
    /** What undoing the turn puts back. */
    val left: List<TurnEdit> get() = edits.filter { it.path !in takenBack }
    val undone: Boolean get() = left.isEmpty()
}

/** What a turn did to one file. */
internal data class TurnEdit(
    val path: String,
    val added: Int = 0,
    val removed: Int = 0,
    val created: Boolean = false
)

/** What an undo took back, for its Undo to put back: [paths], by the turn each was of. */
internal data class TurnUndone(
    val project: String,
    val paths: Map<String, List<String>>,
    val files: List<DemoWorld.GitFile>
)

internal fun DemoServer.registerUndoTurnHandlers() {
    register("undoTurns") { o ->
        val terminal = o.string("terminalId").orEmpty()
        val turns = demoTurns(terminal).filter { !it.second.undone }.asReversed().take(20)
            .map { (id, turn) -> mapOf("id" to id, "at" to turn.at, "files" to turn.left.size) }
        pushAfter(
            0.3,
            mapOf(
                "t" to "undoTurns",
                "ok" to true,
                "turns" to turns,
                "reqId" to o["reqId"]
            )
        )
    }
    register("undoTurnPlan") { o ->
        val checkpoint = o.string("checkpoint").orEmpty()
        val since = o.bool("since") == true
        val refused = demoCantUndo(checkpoint, since)
        val left = demoReach(checkpoint, since).flatMap { it.second.left }
        val plan = if (refused == null) undoPlan(left, since) else null
        answer(o, 0.3, "plan", plan, refused.orEmpty())
    }
    register("undoFilePlan") { o ->
        val turn = world.turnFiles[o.string("checkpoint").orEmpty()]
        val edit = turn?.left?.firstOrNull { it.path == o.string("path") }
        val gone = if (turn == null) TURN_GONE else FILE_BACK
        answer(o, 0.3, "plan", edit?.let { undoPlan(listOf(it)) }, gone)
    }
    register("undoFile") { o ->
        val checkpoint = o.string("checkpoint").orEmpty()
        val path = o.string("path").orEmpty()
        val turn = world.turnFiles[checkpoint]
        val undo = if (turn?.left.orEmpty().any { it.path == path }) {
            demoTakeBack(mapOf(checkpoint to listOf(path)))
        } else {
            null
        }
        answer(o, 0.6, "undo", undo, if (turn == null) TURN_GONE else FILE_BACK)
    }
    register("undoTurn") { o ->
        val checkpoint = o.string("checkpoint").orEmpty()
        val refused = demoCantUndo(checkpoint)
        val undo = if (refused == null) {
            demoTakeBack(checkpoint, since = o.bool("whole") == true)
        } else {
            null
        }
        answer(o, 0.6, "undo", undo, refused.orEmpty())
    }
    register("undoTurnRedo") { o ->
        val taken = world.turnUndos.remove(o.string("undo").orEmpty())
        val reply: Dict = if (taken != null) {
            world.git[taken.project]?.let { repo ->
                val back = taken.files.map { it.path }.toSet()
                repo.files = repo.files.filter { it.path !in back } + taken.files
            }
            demoMarkTurns(taken.paths, undone = false)
            pushGitChanged(taken.project)
            mapOf("ok" to true)
        } else {
            mapOf("ok" to false, "error" to TURN_GONE)
        }
        pushAfter(0.6, mapOf("t" to "undoTurnRedo", "reqId" to o["reqId"]) + reply)
    }
}

/** Answers [o] with [value] under [key], or with why there's none. */
private fun DemoServer.answer(o: Dict, after: Double, key: String, value: Any?, gone: String) {
    val reply: Dict = if (value != null) {
        mapOf("ok" to true, key to value)
    } else {
        mapOf("ok" to false, "error" to gone)
    }
    pushAfter(after, mapOf("t" to o["t"], "reqId" to o["reqId"]) + reply)
}

private fun undoPlan(edits: List<TurnEdit>, since: Boolean = false): Dict {
    val files = edits.groupBy { it.path }.values.map { same ->
        same.first().copy(
            added = same.sumOf { it.added },
            removed = same.sumOf { it.removed }
        )
    }
    return mapOf(
        "files" to files.size,
        "applies" to true,
        "later" to 0,
        "headMoved" to false,
        "others" to false,
        "covered" to true,
        "list" to files.take(LISTED).map { edit ->
            buildMap<String, Any?> {
                put("path", edit.path)
                put("added", edit.added)
                put("removed", edit.removed)
                if (edit.created) put("created", true)
            }
        }
    ) + if (since) mapOf("since" to true) else emptyMap()
}

/**
 * Notes a file the turn of [id]'s last prompt edited, [item] being the edit; gives that
 * prompt when it gained its checkpoint.
 */
internal fun DemoServer.demoCheckpointTurn(id: String, item: Dict): Dict? {
    if (item["kind"] != "tool" || item["what"] != "edit" || item["state"] != "done") return null
    val path = item.string("path")?.takeIf { it.isNotEmpty() } ?: return null
    val items = world.conversations[id] ?: return null
    val at = items.indexOfLast { it["kind"] == "prompt" }
    if (at < 0) return null
    val prompt = items[at].string("id") ?: return null
    val checkpoint = "cp-$prompt"
    val turn = world.turnFiles[checkpoint]
        ?: TurnFiles(id, prompt, items[at].long("at") ?: 0, emptyList())
    val had = turn.edits.firstOrNull { it.path == path }
    val edit = had ?: TurnEdit(path, created = item["verb"] == "Created")
    val now = edit.copy(
        added = edit.added + (item.int("added") ?: 0),
        removed = edit.removed + (item.int("removed") ?: 0)
    )
    val edits = if (had == null) {
        turn.edits + now
    } else {
        turn.edits.map { if (it.path == path) now else it }
    }
    val edited = turn.copy(edits = edits)
    world.turnFiles[checkpoint] = edited
    if (edited.undone || items[at]["checkpoint"] == checkpoint) return null
    items[at] = items[at] + ("checkpoint" to checkpoint)
    return items[at]
}

/** The tab's turns, oldest first. */
private fun DemoServer.demoTurns(terminal: String): List<Pair<String, TurnFiles>> =
    world.turnFiles.filter { it.value.terminal == terminal }.toList()
        .sortedWith(compareBy({ it.second.at }, { it.first }))

/** The turn from [checkpoint] or, with [since], every one the tab took from it on. */
private fun DemoServer.demoReach(
    checkpoint: String,
    since: Boolean
): List<Pair<String, TurnFiles>> {
    val turn = world.turnFiles[checkpoint] ?: return emptyList()
    if (!since) return listOf(checkpoint to turn)
    return demoTurns(turn.terminal).filter { it.second.at >= turn.at }
}

private fun DemoServer.demoCantUndo(checkpoint: String, since: Boolean = false): String? {
    val turn = world.turnFiles[checkpoint] ?: return TURN_GONE
    return if (turn.undone && !since) TURN_BACK else null
}

/**
 * Takes back what the turn from [checkpoint] changed, or with [since] what every turn since
 * did too; the id its Undo names, null when nothing goes back.
 */
internal fun DemoServer.demoTakeBack(checkpoint: String, since: Boolean): String? = demoTakeBack(
    demoReach(checkpoint, since).associate { (id, turn) -> id to turn.left.map { it.path } }
)

/** Takes the files back to how they were before the turn each is named for. */
private fun DemoServer.demoTakeBack(files: Map<String, List<String>>): String? {
    val paths = files.values.flatten().toSet()
    if (paths.isEmpty()) return null
    val turn = world.turnFiles[files.keys.first()] ?: return null
    val project = demoTerminal(turn.terminal)?.project ?: return null
    val repo = world.git[project]
    val taken = repo?.files?.filter { it.path in paths }.orEmpty()
    repo?.let { it.files = it.files.filter { changed -> changed.path !in paths } }
    demoMarkTurns(files, undone = true)
    pushGitChanged(project)
    val undo = "demo-undo-${world.turnUndoNextId}"
    world.turnUndoNextId += 1
    world.turnUndos[undo] = TurnUndone(project, files, taken)
    return undo
}

/**
 * Marks the files on their turns' prompts, or takes the marks away, and a turn's checkpoint
 * off its prompt once all of it is undone, as the Mac's next conversation frame does.
 */
private fun DemoServer.demoMarkTurns(files: Map<String, List<String>>, undone: Boolean) {
    for ((checkpoint, paths) in files) {
        val had = world.turnFiles[checkpoint] ?: continue
        val left = had.takenBack - paths.toSet()
        val turn = had.copy(takenBack = if (undone) left + paths else left)
        world.turnFiles[checkpoint] = turn
        val items = world.conversations[turn.terminal] ?: continue
        val at = items.indexOfFirst { it["id"] == turn.prompt }
        if (at < 0) continue
        val marks = buildMap<String, Any?> {
            if (!turn.undone) put("checkpoint", checkpoint)
            if (turn.takenBack.isNotEmpty()) put("undoneFiles", turn.takenBack)
        }
        items[at] = items[at] - "checkpoint" - "undoneFiles" + marks
        if (turn.terminal in world.conversationWatches) {
            push(conversationFrame(turn.terminal, reset = false, items = listOf(items[at])))
        }
    }
}
