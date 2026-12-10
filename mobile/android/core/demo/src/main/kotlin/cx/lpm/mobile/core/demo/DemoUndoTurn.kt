package cx.lpm.mobile.core.demo

/*
 * Undoing an agent's turn in Demo Mode (`undoTurns`, `undoTurnPlan`, `undoTurn`,
 * `undoTurnRedo`): the files it edited go back to how the branch's last commit has them,
 * as the Mac puts back what it saved as the turn started, and the Undo brings them back.
 * The desktop demo's commands/checkpoints.ts (iOS DemoUndoTurn.swift).
 */

private const val TURN_GONE = "lpm no longer keeps the files from before this turn."

/**
 * The files a demo turn edited, under lpm's checkpoint of it. [prompt]: the turn's prompt
 * entry. [at]: when the turn started, epoch ms.
 */
internal data class TurnFiles(
    val terminal: String,
    val prompt: String,
    val at: Long,
    val paths: List<String>,
    val undone: Boolean = false
)

/** What an undo took back, for its Undo to put back. */
internal data class TurnUndone(
    val project: String,
    val checkpoints: List<String>,
    val files: List<DemoWorld.GitFile>
)

internal fun DemoServer.registerUndoTurnHandlers() {
    register("undoTurns") { o ->
        val terminal = o.string("terminalId").orEmpty()
        val turns = demoTurns(terminal).filter { !it.second.undone }.asReversed().take(20)
            .map { (id, turn) -> mapOf("id" to id, "at" to turn.at, "files" to turn.paths.size) }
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
        val reply: Dict = if (turn != null) {
            mapOf(
                "ok" to true,
                "plan" to mapOf(
                    "files" to turn.paths.size,
                    "applies" to true,
                    "later" to 0,
                    "headMoved" to false,
                    "others" to false,
                    "covered" to true
                )
            )
        } else {
            mapOf("ok" to false, "error" to TURN_GONE)
        }
        pushAfter(0.3, mapOf("t" to "undoTurnPlan", "reqId" to o["reqId"]) + reply)
    }
    register("undoTurn") { o ->
        val undo = demoUndoTurn(o.string("checkpoint").orEmpty(), o.bool("whole") == true)
        val reply: Dict = if (undo != null) {
            mapOf("ok" to true, "undo" to undo)
        } else {
            mapOf("ok" to false, "error" to TURN_GONE)
        }
        pushAfter(0.6, mapOf("t" to "undoTurn", "reqId" to o["reqId"]) + reply)
    }
    register("undoTurnRedo") { o ->
        val taken = world.turnUndos.remove(o.string("undo").orEmpty())
        val reply: Dict = if (taken != null) {
            world.git[taken.project]?.let { repo ->
                val back = taken.files.map { it.path }.toSet()
                repo.files = repo.files.filter { it.path !in back } + taken.files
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

/**
 * Notes a file the turn of [id]'s last prompt edited, [item] being the edit; gives that
 * prompt when it gained its checkpoint.
 */
internal fun DemoServer.demoCheckpointTurn(id: String, item: Dict): Dict? {
    if (item["kind"] != "tool" || item["what"] != "edit") return null
    val path = item.string("path")?.takeIf { it.isNotEmpty() } ?: return null
    val items = world.conversations[id] ?: return null
    val at = items.indexOfLast { it["kind"] == "prompt" }
    if (at < 0) return null
    val prompt = items[at].string("id") ?: return null
    val checkpoint = "cp-$prompt"
    val turn = world.turnFiles[checkpoint]
        ?: TurnFiles(id, prompt, items[at].long("at") ?: 0, emptyList())
    val noted = if (path in turn.paths) turn else turn.copy(paths = turn.paths + path)
    world.turnFiles[checkpoint] = noted
    if (noted.undone || items[at]["checkpoint"] == checkpoint) return null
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
    val project = demoTerminal(turn.terminal)?.project ?: return null
    val checkpoints = if (whole) {
        demoTurns(turn.terminal).filter { it.second.at >= turn.at }.map { it.first }
    } else {
        listOf(checkpoint)
    }
    val paths = checkpoints.flatMap { world.turnFiles[it]?.paths.orEmpty() }.toSet()
    val repo = world.git[project]
    val taken = repo?.files?.filter { it.path in paths }.orEmpty()
    repo?.let { it.files = it.files.filter { file -> file.path !in paths } }
    demoMarkTurns(checkpoints, undone = true)
    pushGitChanged(project)
    val undo = "demo-undo-${world.turnUndoNextId}"
    world.turnUndoNextId += 1
    world.turnUndos[undo] = TurnUndone(project, checkpoints, taken)
    return undo
}

/**
 * Takes the turns' checkpoints off their prompts, or puts them back, as the Mac's next
 * conversation frame does.
 */
private fun DemoServer.demoMarkTurns(checkpoints: List<String>, undone: Boolean) {
    for (checkpoint in checkpoints) {
        val turn = world.turnFiles[checkpoint] ?: continue
        world.turnFiles[checkpoint] = turn.copy(undone = undone)
        val items = world.conversations[turn.terminal] ?: continue
        val at = items.indexOfFirst { it["id"] == turn.prompt }
        if (at < 0) continue
        items[at] =
            if (undone) items[at] - "checkpoint" else items[at] + ("checkpoint" to checkpoint)
        if (turn.terminal in world.conversationWatches) {
            push(conversationFrame(turn.terminal, reset = false, items = listOf(items[at])))
        }
    }
}
