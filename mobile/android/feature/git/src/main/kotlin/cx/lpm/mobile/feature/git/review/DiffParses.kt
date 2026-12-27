package cx.lpm.mobile.feature.git.review

import cx.lpm.mobile.core.model.GitDiffResult
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.expandDiff
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.core.ui.diff.hideWhitespace
import cx.lpm.mobile.feature.git.data.OpenedGaps
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Each file's parsed and highlighted diff, built on [dispatcher] once per distinct
 * diff text: a refresh that brings back the same diff keeps its parse, a changed one
 * drops it (the file shows "Loading diff…") until the new parse lands. The lines of its
 * opened gaps go in with it, and [onOpened] says whether they fit.
 */
internal class DiffParses(
    private val scope: CoroutineScope,
    private val dispatcher: CoroutineDispatcher,
    private val onOpened: (path: String, fits: Boolean) -> Unit = { _, _ -> }
) {
    private data class Source(val diff: String, val opened: OpenedGaps?)

    private val mutable = MutableStateFlow<Map<String, ParsedDiff>>(emptyMap())

    /** path → parse. */
    val parsed: StateFlow<Map<String, ParsedDiff>> = mutable.asStateFlow()

    private val mutableQuiet = MutableStateFlow<Map<String, ParsedDiff>>(emptyMap())

    /** path → the same without its whitespace changes, for the files that have any. */
    val quiet: StateFlow<Map<String, ParsedDiff>> = mutableQuiet.asStateFlow()

    private val sources = mutableMapOf<String, Source>()
    private val jobs = mutableMapOf<String, Job>()

    /** The project's current diffs, and the gaps opened in them, by path. */
    fun update(diffs: Map<String, GitDiffResult>, opened: Map<String, OpenedGaps> = emptyMap()) {
        for (path in sources.keys - diffs.keys) forget(path)
        for ((path, result) in diffs) {
            if (result.binary || result.diff.isBlank()) {
                forget(path)
                continue
            }
            val source = Source(result.diff, opened[path]?.takeIf { it.ranges.isNotEmpty() })
            if (sources[path] == source) continue
            if (sources[path]?.diff == source.diff) jobs.remove(path)?.cancel() else forget(path)
            sources[path] = source
            // The opened lines are of the diff before, and the new ones are on their way.
            if (source.opened != null && source.opened.diff != source.diff) continue
            jobs[path] = scope.launch { build(path, source) }
        }
    }

    private suspend fun build(path: String, source: Source) {
        val (file, ranges) = source.opened?.let { it.file to it.ranges } ?: (null to emptyList())
        val (text, parse, still) = withContext(dispatcher) {
            val text = file?.let { expandDiff(source.diff, it, ranges) }
            val shown = text ?: source.diff
            val opened = if (text == null) emptyList() else ranges
            Triple(
                text,
                ParsedDiff.parse(shown, extension(path)),
                hideWhitespace(shown, opened)?.let { ParsedDiff.parse(it, extension(path)) }
            )
        }
        if (sources[path] != source) return
        mutableQuiet.update { if (still == null) it - path else it + (path to still) }
        mutable.update { it + (path to parse) }
        if (file != null) onOpened(path, text != null)
    }

    private fun forget(path: String) {
        jobs.remove(path)?.cancel()
        sources.remove(path)
        if (path in mutableQuiet.value) mutableQuiet.update { it - path }
        if (path in mutable.value) mutable.update { it - path }
    }
}

/** `NSString.lastPathComponent`. */
internal fun lastPathComponent(path: String): String {
    val trimmed = path.trimEnd('/')
    return if (trimmed.isEmpty()) path else trimmed.substringAfterLast('/')
}
