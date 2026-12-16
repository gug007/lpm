package cx.lpm.mobile.feature.git.data

import androidx.compose.runtime.Immutable
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.readFile
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.ui.diff.DiffGap
import cx.lpm.mobile.core.ui.diff.fileLines
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * What a file's diff shows beyond its own lines: [ranges], numbered as in the old file,
 * out of [file], the new version's lines (null when they didn't come). [diff] is the one
 * both are of; while it's behind the file's current diff, the new text is on its way.
 */
@Immutable
data class OpenedGaps(val diff: String, val file: List<String>?, val ranges: List<IntRange>)

/** The gap last tapped in a file, while its lines are on their way or didn't come. */
@Immutable
data class GapStep(val gap: DiffGap, val failed: Boolean)

@Immutable
data class DiffGapsState(
    val opened: Map<GitDiffKey, OpenedGaps> = emptyMap(),
    val steps: Map<GitDiffKey, GapStep> = emptyMap()
)

/**
 * The unchanged lines put back into the diffs on the Changes screen, around the gaps
 * tapped there (iOS `DiffGapsStore`). Each file's text comes from the Mac once per diff.
 */
class DiffGapsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(DiffGapsState())
    val state: StateFlow<DiffGapsState> = mutable.asStateFlow()

    // What to do with each file asked for, once it's here.
    private val waiting = mutableMapOf<GitDiffKey, (List<String>?) -> Unit>()
    private val timeout = GenerationTimeout<GitDiffKey>(session.scope)
    private val refreshes = GenerationTimeout<GitDiffKey>(session.scope)
    private var diffWatch: Job? = null

    private val git: GitStore get() = session.store()

    override fun wire(client: LpmClient) {
        client.onFile = { project, path, text ->
            for (scope in listOf(project, GitExtrasStore.branchKey(project))) {
                apply(GitDiffKey(scope, path), text?.let(::fileLines))
            }
        }
        if (diffWatch != null) return
        diffWatch = session.scope.launch { git.state.collect { refresh() } }
    }

    override fun reset() {
        diffWatch?.cancel()
        diffWatch = null
        waiting.clear()
        timeout.cancelAll()
        refreshes.cancelAll()
        mutable.value = DiffGapsState()
    }

    /** A tap on [gap]. [last] is the last line the diff shows, in the new file's numbers. */
    fun open(key: GitDiffKey, gap: DiffGap, last: Int) {
        val diff = diff(key) ?: return
        step(key, GapStep(gap, failed = false))
        val opened = mutable.value.opened[key]
        val show = { file: List<String>? ->
            if (file == null) {
                fail(key)
            } else {
                val whole = if (gap.count == null) gap.copy(count = file.size - last) else gap
                val before = mutable.value.opened[key]?.ranges.orEmpty()
                set(key, OpenedGaps(diff(key) ?: diff, file, before + whole.opening))
            }
        }
        if (opened?.file != null && opened.diff == diff) show(opened.file) else ask(key, show)
    }

    /** The diff was built with its lines put back, unless the file isn't the one it's of. */
    fun shown(key: GitDiffKey, fits: Boolean) {
        if (fits) {
            step(key, null)
        } else {
            set(key, null)
            fail(key)
        }
    }

    /**
     * Diffs changed: the lines put back in them are read again, and the diff doesn't wait
     * long for them.
     */
    private fun refresh() {
        for ((key, opened) in mutable.value.opened) {
            val diff = diff(key)
            if (diff == null) {
                set(key, null)
            } else if (diff != opened.diff && key !in waiting) {
                step(key, null)
                refreshes.arm(key, REFRESH_WAIT_MS) {
                    set(key, opened.copy(diff(key) ?: diff, null))
                }
                ask(key) { file ->
                    refreshes.cancel(key)
                    val ranges = mutable.value.opened[key]?.ranges ?: return@ask
                    set(key, OpenedGaps(diff(key) ?: diff, file, ranges))
                }
            }
        }
    }

    private fun diff(key: GitDiffKey): String? =
        git.state.value.diffs[key]?.takeUnless { it.binary }?.diff

    private fun ask(key: GitDiffKey, done: (List<String>?) -> Unit) {
        waiting[key] = done
        val project = GitExtrasStore.branchProject(key.project) ?: key.project
        session.client?.readFile(project, key.path)
        timeout.arm(key, READ_TIMEOUT_MS) { apply(key, null) }
    }

    private fun apply(key: GitDiffKey, file: List<String>?) {
        val done = waiting.remove(key) ?: return
        timeout.cancel(key)
        done(file)
    }

    private fun fail(key: GitDiffKey) {
        mutable.value.steps[key]?.let { step(key, it.copy(failed = true)) }
    }

    private fun step(key: GitDiffKey, step: GapStep?) = mutable.update {
        it.copy(steps = if (step == null) it.steps - key else it.steps + (key to step))
    }

    private fun set(key: GitDiffKey, opened: OpenedGaps?) = mutable.update {
        it.copy(opened = if (opened == null) it.opened - key else it.opened + (key to opened))
    }

    private companion object {
        const val READ_TIMEOUT_MS = 20_000L
        const val REFRESH_WAIT_MS = 1_000L
    }
}
