package cx.lpm.mobile.core.demo

/*
 * Undoing an agent's turn in Demo Mode (`undoTurns`, `undoTurnPlan`, `undoTurn`,
 * `undoTurnRedo`), or one file of it (`undoFilePlan`, `undoFile`): the files it edited go
 * back to how the branch's last commit has them, as the Mac puts back what it saved as the
 * turn started, and the Undo brings them back. The desktop demo's commands/checkpoints.ts
 * (iOS DemoUndoTurn.swift).
 */

private const val TURN_GONE = "lpm no longer keeps the files from before this turn."
private const val FILE_BACK = "This file is already back to how it was before this turn."
private const val LISTED = 6

/**
 * The files a demo turn edited, under lpm's checkpoint of it. [prompt]: the turn's prompt
 * entry. [at]: when the turn started, epoch ms. [takenBack]: the files undone one by one.
 */
internal data class TurnFiles(
    val terminal: String,
    val prompt: String,
    val at: Long,
    val edits: List<TurnEdit>,
    val takenBack: List<String> = emptyList(),
    val undone: Boolean = false
) {
    /** What undoing the turn puts back. */
    val left: List<TurnEdit> get() = edits.filter { it.path !in takenBack }
}

/** What a turn did to one file. */
internal data class TurnEdit(
    val path: String,
    val added: Int = 0,
    val removed: Int = 0,
    val created: Boolean = false
)

/** What an undo took back, for its Undo to put back; [path], the one file it was. */
internal data class TurnUndone(
    val project: String,
    val checkpoints: List<String>,
    val path: String?,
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
        val turn = world.turnFiles[o.string("checkpoint").orEmpty()]
        answer(o, 0.3, "plan", turn?.let { undoPlan(it.left) }, TURN_GONE)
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
            demoTakeBack(setOf(path), listOf(checkpoint), file = path)
        } else {
            null
        }
        answer(o, 0.6, "undo", undo, if (turn == null) TURN_GONE else FILE_BACK)
    }
    register("undoTurn") { o ->
        val undo = demoUndoTurn(o.string("checkpoint").orEmpty(), o.bool("whole") == true)
        answer(o, 0.6, "undo", undo, TURN_GONE)
    }
    register("undoTurnRedo") { o ->
        val taken = world.turnUndos.remove(o.string("undo").orEmpty())
        val reply: Dict = if (taken != null) {
            world.git[taken.project]?.let { repo ->
                val back = taken.files.map { it.path }.toSet()
                repo.files = repo.files.filter { it.path !in back } + taken.files
            }
            taken.path?.let { path ->
                val checkpoint = taken.checkpoints.first()
                world.turnFiles[checkpoint]?.let {
                    world.turnFiles[checkpoint] = it.copy(takenBack = it.takenBack - path)
                }
            }
            demoMarkTurns(taken.checkpoints, undone = false)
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

private fun undoPlan(edits: List<TurnEdit>): Dict = mapOf(
    "files" to edits.size,
    "applies" to true,
    "later" to 0,
    "headMoved" to false,
    "others" to false,
    "covered" to true,
    "list" to edits.take(LISTED).map { edit ->
        buildMap<String, Any?> {
            put("path", edit.path)
            put("added", edit.added)
            put("removed", edit.removed)
            if (edit.created) put("created", true)
        }
    }
)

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
    world.turnFiles[checkpoint] = turn.copy(edits = edits)
    if (turn.undone || items[at]["checkpoint"] == checkpoint) return null
    items[at] = items[at] + ("checkpoint" to checkpoint)
    return items[at]
}

/** The tab's turns, oldest first. */
private fun DemoServer.demoTurns(terminal: String): List<Pair<String, TurnFiles>> =
    world.turnFiles.filter { it.value.terminal == terminal }.toList()
        .sortedWith(compareBy({ it.second.at }, { it.first }))

/**
 * Takes back what the turn from [checkpoint] changed, or with [whole] what every turn
 * since did too; the id its Undo names, null when lpm keeps no such turn.
 */
private fun DemoServer.demoUndoTurn(checkpoint: String, whole: Boolean): String? {
    val turn = world.turnFiles[checkpoint] ?: return null
    val checkpoints = if (whole) {
        demoTurns(turn.terminal).filter { it.second.at >= turn.at }.map { it.first }
    } else {
        listOf(checkpoint)
    }
    val paths = checkpoints.flatMap { world.turnFiles[it]?.left.orEmpty() }.map { it.path }
    return demoTakeBack(paths.toSet(), checkpoints)
}

/**
 * Takes [paths] back to how they were before the turns from [checkpoints], or the one [file]
 * of its turn, which keeps its checkpoint for the others.
 */
private fun DemoServer.demoTakeBack(
    paths: Set<String>,
    checkpoints: List<String>,
    file: String? = null
): String? {
    val first = checkpoints.firstOrNull() ?: return null
    val turn = world.turnFiles[first] ?: return null
    val project = demoTerminal(turn.terminal)?.project ?: return null
    val repo = world.git[project]
    val taken = repo?.files?.filter { it.path in paths }.orEmpty()
    repo?.let { it.files = it.files.filter { changed -> changed.path !in paths } }
    val now = if (file == null) turn else turn.copy(takenBack = turn.takenBack + file)
    world.turnFiles[first] = now
    demoMarkTurns(checkpoints, undone = file == null || now.left.isEmpty())
    pushGitChanged(project)
    val undo = "demo-undo-${world.turnUndoNextId}"
    world.turnUndoNextId += 1
    world.turnUndos[undo] = TurnUndone(project, checkpoints, file, taken)
    return undo
}

/**
 * Takes the turns' checkpoints off their prompts, or puts them back, with the files undone
 * one by one, as the Mac's next conversation frame does.
 */
private fun DemoServer.demoMarkTurns(checkpoints: List<String>, undone: Boolean) {
    for (checkpoint in checkpoints) {
        val turn = world.turnFiles[checkpoint] ?: continue
        world.turnFiles[checkpoint] = turn.copy(undone = undone)
        val items = world.conversations[turn.terminal] ?: continue
        val at = items.indexOfFirst { it["id"] == turn.prompt }
        if (at < 0) continue
        val marks = buildMap<String, Any?> {
            if (!undone) put("checkpoint", checkpoint)
            if (turn.takenBack.isNotEmpty()) put("undoneFiles", turn.takenBack)
        }
        items[at] = items[at] - "checkpoint" - "undoneFiles" + marks
        if (turn.terminal in world.conversationWatches) {
            push(conversationFrame(turn.terminal, reset = false, items = listOf(items[at])))
        }
    }
}
