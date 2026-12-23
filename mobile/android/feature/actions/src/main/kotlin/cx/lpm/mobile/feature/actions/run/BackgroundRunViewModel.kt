package cx.lpm.mobile.feature.actions.run

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.actions.ActionsState
import cx.lpm.mobile.core.data.actions.ActionsStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.tellwhen.TellWhenState
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TestReport
import cx.lpm.mobile.core.navigation.FilePreviewKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class BackgroundRunUiState(
    val text: String = "",
    val status: RunStatus = RunStatus.Starting,
    /** Until its first poll a just-started run counts as running; a reaped one doesn't. */
    val running: Boolean = true,
    /** Tell Me When It Finishes shows, once the Mac has the run to wait on. */
    val tells: Boolean = false,
    /** The Mac will tell when it ends. */
    val told: Boolean = false,
    /** What its tests came to, once it ended, when it ran some. */
    val tests: TestReport? = null,
    /** The tab [tests] opens on. */
    val openingTab: TestReport.Tab = TestReport.Tab.Output,
    /** False for an SSH project: its files are on another machine. */
    val opensFiles: Boolean = false
)

/** One background run's live output (iOS `BackgroundRunSheet`), polled while it runs. */
@HiltViewModel(assistedFactory = BackgroundRunViewModel.Factory::class)
class BackgroundRunViewModel @AssistedInject constructor(
    @Assisted("project") private val project: String,
    @Assisted("runId") private val runId: String,
    @Assisted private val sessionKey: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val session: MacSession? = sessions[sessionKey]
    private val store: ActionsStore? = session?.store()
    private val tellWhen: TellWhenStore? = session?.store()
    private val projects: ProjectsStore? = session?.store()

    val uiState: StateFlow<BackgroundRunUiState> = combine(
        store?.state ?: flowOf(ActionsState()),
        tellWhen?.state ?: flowOf(TellWhenState()),
        projects?.state ?: flowOf(null)
    ) { s, tells, projects ->
        val output = s.outputs[runId]
        val running = s.isRunning(runId)
        BackgroundRunUiState(
            text = output?.text.orEmpty(),
            status = RunStatus.of(s, runId),
            running = running,
            tells = tells.available && running && output?.running == true,
            told = tells.isArmed(runId),
            tests = output?.tests,
            openingTab = output?.tests?.openingTab(output.success) ?: TestReport.Tab.Output,
            opensFiles = projects?.project(project)?.isRemote != true
        )
    }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), BackgroundRunUiState())

    /** Poll the Mac every 2 s while the run goes; returns once it ends. */
    suspend fun follow() {
        store?.follow(project, runId)
    }

    fun stop() {
        store?.cancel(runId)
    }

    /** Returns true once it waits on a real Mac, whose word may come as a notification. */
    fun tellWhen(label: String, on: Boolean): Boolean {
        val store = tellWhen ?: return false
        if (!on) {
            store.cancelAction(runId)
            return false
        }
        store.tellAction(project, runId, label)
        return session?.state?.value?.demoMode == false
    }

    /** Where to open a failed test's file. */
    fun fileOf(failure: TestReport.Failure): FilePreviewKey = FilePreviewKey(
        project = project,
        paths = failure.paths(store?.state?.value?.outputs?.get(runId)?.cwd.orEmpty()),
        line = failure.line ?: 0,
        session = sessionKey
    )

    fun notificationsDenied() {
        tellWhen?.notificationsDenied()
    }

    @AssistedFactory
    interface Factory {
        fun create(
            @Assisted("project") project: String,
            @Assisted("runId") runId: String,
            sessionKey: SessionKey
        ): BackgroundRunViewModel
    }
}
