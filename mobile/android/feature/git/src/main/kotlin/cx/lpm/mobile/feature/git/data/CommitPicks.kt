package cx.lpm.mobile.feature.git.data

import cx.lpm.mobile.core.data.git.FileChangesRead
import cx.lpm.mobile.core.data.git.GitDiffKey
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.model.CommitCarry
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Keeps the ticks of files that go in without some of their changes on the same changes
 * while the files move on (iOS `GitExtrasStore+Parts`). [ReviewDraftsStore]'s part.
 */
internal class CommitPicks(
    private val session: MacSession,
    private val drafts: () -> Map<String, CommitDraft>,
    private val update: (String, (CommitDraft) -> CommitDraft) -> Unit
) {
    private val git: GitStore get() = session.store()
    private val extras: GitExtrasStore get() = session.store()

    private var last = GitState()

    /** The last look at a project's picked files, which the next one waits for. */
    private val reading = mutableMapOf<String, Job>()

    fun start() {
        last = git.state.value
    }

    fun reset() {
        reading.values.forEach { it.cancel() }
        reading.clear()
    }

    fun note(s: GitState) {
        val before = last
        last = s
        s.commitStops.forEach { (project, stops) ->
            if (stops != before.commitStops[project]) followStopped(project, s)
        }
        drafts().forEach { (project, draft) ->
            // A running commit reads its files again once it fails, and knows by then what
            // a hook did to them.
            if (project in s.committing) return@forEach
            draft.picks.keys.forEach { path ->
                val key = GitDiffKey(project, path)
                val diff = s.diffs[key]?.diff
                if (diff != null && diff != before.diffs[key]?.diff) {
                    follow(project) { reread(project, path, CommitCarry.Text) }
                }
            }
        }
    }

    /**
     * [act] on the stopped commit once its picked files are read again, unless its panel
     * was closed meanwhile.
     */
    fun whenRead(project: String, act: () -> Unit) {
        if (reading[project]?.isActive != true) return act()
        follow(project) { if (project in git.state.value.hookFailures) act() }
    }

    /**
     * A commit didn't go through: its picked files are read again, so it can be sent
     * again. In the ones a hook reformatted, the ticks go by place.
     */
    private fun followStopped(project: String, s: GitState) {
        val picked = drafts()[project]?.picks?.keys.orEmpty() +
            s.stoppedCommits[project]?.picks.orEmpty().map { it.path }
        if (picked.isEmpty()) return
        val placed = s.hookFailures[project]?.changed.orEmpty()
        follow(project) {
            picked.sorted().forEach {
                reread(project, it, if (it in placed) CommitCarry.Place else CommitCarry.Text)
            }
        }
    }

    private fun follow(project: String, work: suspend () -> Unit) {
        val before = reading[project]
        reading[project] = session.scope.launch {
            before?.join()
            work()
        }
    }

    private suspend fun reread(project: String, path: String, by: CommitCarry) {
        // Out of reach for now: the commit itself checks the file again.
        val read = extras.fileChanges(project, path) as? FileChangesRead.Done ?: return
        update(project) { it.follow(path, read.file, by) }
        val s = git.state.value
        val stopped = s.stoppedCommits[project] ?: return
        if (project !in s.committing) {
            git.replaceStopped(project, stopped.carried(path, read.file, by))
        }
    }
}
