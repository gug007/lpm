package cx.lpm.mobile.core.data.git

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** [GitState.notice]: each project's current confirmation, let go once its time is up. */
internal class GitNotices(
    private val scope: CoroutineScope,
    private val state: MutableStateFlow<GitState>
) {
    private val expiry = mutableMapOf<String, Job>()

    fun show(project: String, notice: GitNotice) {
        state.update { it.copy(notice = it.notice + (project to notice)) }
        expiry.remove(project)?.cancel()
        if (notice.busy) return
        expiry[project] = scope.launch {
            delay(notice.shownMs)
            expiry.remove(project)
            state.update { it.copy(notice = it.notice - project) }
        }
    }

    fun dismiss(project: String) {
        expiry.remove(project)?.cancel()
        state.update { it.copy(notice = it.notice - project) }
    }

    fun dismissBusy(project: String) {
        if (state.value.notice[project]?.busy == true) dismiss(project)
    }

    fun reset() {
        expiry.values.forEach { it.cancel() }
        expiry.clear()
    }
}
