package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.CommitFileChanges

/**
 * Demo answers for committing only some of a file's changes (iOS `DemoCommitParts`): what
 * they are, and the file with the rest of them once those are in.
 */
internal fun DemoServer.registerCommitPartsHandlers() {
    register("gitFileParts") { o ->
        val project = o.string("project") ?: return@register
        val path = o.string("path") ?: return@register
        pushAfter(0.2) {
            mapOf(
                "t" to "gitFileParts",
                "project" to project,
                "path" to path,
                "reqId" to o["reqId"],
                "ok" to true,
                "file" to demoFileParts(project, path)
            )
        }
    }
}

private fun DemoServer.demoFileParts(project: String, path: String): Dict? {
    val file = world.git[project]?.files?.firstOrNull { it.path == path }
    if (file?.status != "modified") return null
    val diff = demoDiff(project, path)
    return mapOf(
        "stamp" to demoPartsStamp(diff),
        "diff" to diff,
        "parts" to CommitFileChanges.changes(diff).size,
        "modeChanged" to false
    )
}

/**
 * [files] with the picked changes of [parts] committed and the others left uncommitted, or
 * the refusal when a file isn't as it was picked.
 */
internal fun DemoServer.demoCommitParts(
    project: String,
    files: List<DemoWorld.GitFile>,
    parts: List<Dict>
): Pair<List<DemoWorld.GitFile>, String?> {
    var left = files
    for (part in parts) {
        val path = part.string("path").orEmpty()
        val diff = demoDiff(project, path)
        val file = left.firstOrNull { it.path == path }
        if (file == null || part.string("stamp") != demoPartsStamp(diff)) {
            return files to "$path changed after you picked its changes. Check it again."
        }
        val picked = (part["parts"] as? List<*>).orEmpty().mapNotNull { (it as? Number)?.toInt() }
        val rest = demoDiffLeft(diff, picked.toSet())
        left = if (rest == null) {
            left - file
        } else {
            left.map { if (it === file) it.copy(diff = rest, stamp = it.stamp + "+") else it }
        }
    }
    return left to null
}

private fun demoPartsStamp(diff: String): String = "demo-${diff.encodeToByteArray().size}"

/**
 * [diff] once the changes in [committed] are part of the last commit; null when that is all
 * of them.
 */
internal fun demoDiffLeft(diff: String, committed: Set<Int>): String? {
    val lines = diff.split('\n')
    val first = lines.indexOfFirst { it.startsWith("@@") }.takeIf { it >= 0 } ?: return null
    val out = lines.take(first).toMutableList()
    var change = -1
    var shift = 0
    var at = first
    while (at < lines.size) {
        val end = (at + 1 until lines.size).firstOrNull { lines[it].startsWith("@@") } ?: lines.size
        val body = lines.subList(at + 1, end)
        val hunk = mutableListOf<String>()
        var inChange = false
        for (line in body) {
            val changed = line.startsWith("+") || line.startsWith("-")
            if (changed && !inChange) change++
            inChange = changed
            if (!changed || change !in committed) {
                hunk += line
            } else if (line.startsWith("+")) {
                hunk += " " + line.drop(1)
            }
        }
        val added = hunk.count { it.startsWith("+") }
        val removed = hunk.count { it.startsWith("-") }
        val header = CommitFileChanges.header(lines[at])
        if (added + removed > 0 && header != null) {
            val context = lines[at].split("@@").drop(2).joinToString("@@")
            out += "@@ -${header.oldStart + shift},${hunk.size - added} " +
                "+${header.newStart},${hunk.size - removed} @@$context"
            out += hunk
        }
        // What went in moves the last commit's lines below it.
        shift += hunk.size - added - body.count { !it.startsWith("+") }
        at = end
    }
    return if (out.size > first) out.joinToString("\n") else null
}
