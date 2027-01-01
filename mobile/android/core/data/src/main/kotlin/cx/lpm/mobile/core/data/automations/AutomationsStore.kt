package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.answerJobQuestion
import cx.lpm.mobile.core.data.client.continueJobRun
import cx.lpm.mobile.core.data.client.deleteJob
import cx.lpm.mobile.core.data.client.dismissJobQuestion
import cx.lpm.mobile.core.data.client.mailPreview
import cx.lpm.mobile.core.data.client.markAllJobsSeen
import cx.lpm.mobile.core.data.client.markJobSeen
import cx.lpm.mobile.core.data.client.requestJobConfig
import cx.lpm.mobile.core.data.client.requestJobHistory
import cx.lpm.mobile.core.data.client.requestJobLiveOutput
import cx.lpm.mobile.core.data.client.requestJobs
import cx.lpm.mobile.core.data.client.runJob
import cx.lpm.mobile.core.data.client.saveJob
import cx.lpm.mobile.core.data.client.sendJobFollowup
import cx.lpm.mobile.core.data.client.setJobEnabled
import cx.lpm.mobile.core.data.client.skipJobRun
import cx.lpm.mobile.core.data.client.stopJob
import cx.lpm.mobile.core.data.client.takeOverJob
import cx.lpm.mobile.core.data.client.withdraw
import cx.lpm.mobile.core.data.push.AnswerOutcome
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMailAnswer
import cx.lpm.mobile.core.model.openTargets
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonObject

/**
 * The Mac's scheduled automations (iOS `AppModel`'s automations area): the list,
 * each job's run history and live output, run/stop/enable, read state, follow-ups,
 * and the editor's config read and writes. The list arrives with every `ready` and
 * again whenever the Mac says it changed.
 */
class AutomationsStore(private val session: MacSession) : SessionStore {
    internal val mutable = MutableStateFlow(AutomationsState())
    val state: StateFlow<AutomationsState> = mutable.asStateFlow()

    private val timeout = GenerationTimeout<String>(session.scope)
    private val mailTimeout = GenerationTimeout<String>(session.scope)

    // Whose mail was last asked for, to ask again when the link took the answer with it.
    private var mailAsked: AutomationJob? = null
    private val answerWaiters = mutableMapOf<String, CompletableDeferred<String?>>()
    internal val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        val c = client
        c.onJobs = { jobs, machines, defaultAgent, missingAgents, error ->
            mutable.update {
                if (error != null) {
                    it.copy(loaded = true, error = error)
                } else {
                    it.copy(
                        jobs = jobs,
                        machines = machines,
                        defaultAgent = defaultAgent,
                        missingAgents = missingAgents,
                        canPause = LpmClient.PAUSE_JOBS_FEATURE in c.hostFeatures,
                        canSkip = LpmClient.SKIP_JOB_RUN_FEATURE in c.hostFeatures,
                        loaded = true
                    )
                }
            }
        }
        c.onJobHistory = { project, jobId, entries, error ->
            val key = automationKey(project, jobId)
            mutable.update {
                val loading = it.historyLoading - key
                if (error == null) {
                    it.copy(
                        historyLoading = loading,
                        history = it.history + (key to entries),
                        historyReads = it.historyReads +
                            (key to (it.historyReads[key] ?: 0) + 1)
                    )
                } else {
                    it.copy(historyLoading = loading, error = error)
                }
            }
        }
        c.onJobLiveOutput = { project, jobId, live, error ->
            val key = automationKey(project, jobId)
            mutable.update {
                val output = live?.let { l -> it.liveOutput + (key to l) } ?: (it.liveOutput - key)
                it.copy(liveOutput = output, error = error ?: it.error)
            }
        }
        c.onMailPreview = { project, jobId, mail, error ->
            val key = automationKey(project, jobId)
            mailTimeout.cancel(key)
            val answer = mail?.let(AutomationMailAnswer::Found)
                ?: error?.let(AutomationMailAnswer::Failed)
            mutable.update {
                it.copy(mail = answer?.let { a -> it.mail + (key to a) } ?: (it.mail - key))
            }
        }
        c.onAutomationsPause = { error ->
            mutable.update { it.copy(pausing = false, error = error ?: it.error) }
            c.requestJobs()
        }
        c.onAutomationMutation = { project, jobId, error ->
            val key = automationKey(project, jobId)
            mutable.update { it.copy(pending = it.pending - key, error = error ?: it.error) }
            c.requestJobs()
            if (key in state.value.history) c.requestJobHistory(project, jobId)
        }
        c.onAutomationFollowup = { project, jobId, error ->
            val key = automationKey(project, jobId)
            mutable.update {
                val errors = error?.let { e -> it.followupError + (key to e) } ?: it.followupError
                it.copy(pending = it.pending - key, followupError = errors)
            }
            c.requestJobs()
            c.requestJobHistory(project, jobId)
            c.requestJobLiveOutput(project, jobId)
        }
        // The Mac's jobs-changed that follows refreshes the list and histories.
        c.onAutomationAnswer = { project, jobId, error ->
            val key = automationKey(project, jobId)
            mutable.update {
                val errors = error?.let { e -> it.askError + (key to e) } ?: (it.askError - key)
                it.copy(pending = it.pending - key, askError = errors)
            }
            answerWaiters.remove(key)?.complete(error)
        }
        c.onJobConfig = { _, _, job, error ->
            mutable.update {
                if (error != null) {
                    it.copy(jobConfigLoadingKey = null, jobConfigError = error)
                } else {
                    it.copy(jobConfigLoadingKey = null, jobConfigBody = job)
                }
            }
        }
        c.onJobSaved = { id, error ->
            finishMutation(error, c) { it.withSaved(id) }
        }
        c.onJobDeleted = { _, error ->
            finishMutation(error, c) { it.copy(removing = false) }
        }
        c.onJobsChanged = {
            c.requestJobs()
            for (key in state.value.history.keys) {
                // A standalone job's project is the empty sentinel, so the split keeps
                // the empty leading part.
                val parts = key.split("\n", limit = 2)
                if (parts.size == 2) c.requestJobHistory(parts[0], parts[1])
            }
        }
    }

    override fun reset() {
        timeout.cancelAll()
        mailTimeout.cancelAll()
        mailAsked = null
        mutable.value = AutomationsState()
    }

    override fun onConnectionReset() {
        mailTimeout.cancelAll()
        mutable.update {
            it.copy(
                pending = emptySet(),
                historyLoading = emptySet(),
                pausing = false,
                mail = it.mail.filterValues { answer -> answer != AutomationMailAnswer.Checking }
            )
        }
    }

    override fun onReady(client: LpmClient) {
        val job = mailAsked ?: return
        if (automationKey(job.runProject, job.id) !in state.value.mail) loadMail(job)
    }

    fun load() {
        client?.requestJobs()
    }

    /** Pull to refresh: the list again, or a reconnect when the link is down. */
    suspend fun refresh() {
        val c = client
        if (session.state.value.isReady && c != null) {
            c.requestJobs()
        } else {
            session.reconnectIfNeeded()
        }
        delay(REFRESH_SETTLE_MS)
    }

    fun loadHistory(project: String, jobId: String) {
        val key = automationKey(project, jobId)
        mutable.update { it.copy(historyLoading = it.historyLoading + key) }
        client?.requestJobHistory(project, jobId)
    }

    fun loadLiveOutput(project: String, jobId: String) {
        client?.requestJobLiveOutput(project, jobId)
    }

    /** Asks again each time it's shown: the mail may have changed. */
    fun loadMail(job: AutomationJob) {
        if (job.eventOn != "mailReceived") return
        mailAsked = job
        val c = client ?: return
        if (LpmClient.MAIL_PREVIEW_FEATURE !in c.hostFeatures) return
        val key = automationKey(job.runProject, job.id)
        mutable.update {
            it.copy(mail = mapOf(key to AutomationMailAnswer.Checking) + it.mail)
        }
        c.mailPreview(job.runProject, job.id)
        mailTimeout.arm(key, MAIL_TIMEOUT_MS) {
            mutable.update {
                if (it.mail[key] != AutomationMailAnswer.Checking) return@update it
                it.copy(mail = it.mail + (key to AutomationMailAnswer.Failed(NO_MAIL_REPLY)))
            }
        }
    }

    /**
     * Run, stop and pause reach every folder the job runs in: a shared job is one row
     * on screen but keeps its state — and its runs — per project. A run doesn't start
     * where the last one's copy still waits, and can be for one [project].
     */
    fun run(job: AutomationJob, project: String? = null) =
        forEachTarget(job, project?.let(::listOf) ?: job.openTargets) { c, target ->
            c.runJob(target, job.id)
        }

    /** Stops the run in [project], or in every folder it runs in. */
    fun stop(job: AutomationJob, project: String? = null) =
        forEachTarget(job, project?.let(::listOf) ?: job.runTargets) { c, target ->
            c.stopJob(target, job.id)
        }

    /** Stops the Claude run in [project] and carries it on in a terminal on the Mac. */
    fun takeOver(job: AutomationJob, project: String) {
        val c = client ?: return
        mutable.update { it.copy(pending = it.pending + automationKey(project, job.id)) }
        c.takeOverJob(project, job.id)
    }

    /** Resumes a finished run's conversation in a new terminal tab on the Mac. */
    fun continueRun(job: AutomationJob, project: String, at: Long) =
        forEachTarget(job, listOf(project)) { c, target -> c.continueJobRun(target, job.id, at) }

    fun setEnabled(job: AutomationJob, enabled: Boolean) =
        forEachTarget(job) { c, target -> c.setJobEnabled(target, job.id, enabled) }

    /** Leaves out its next run in every project it runs in, or puts it back. */
    fun skipNext(job: AutomationJob, skip: Boolean) =
        forEachTarget(job, job.runTargets - job.archivedTargets.toSet()) { c, target ->
            c.skipJobRun(target, job.id, skip, job.nextFireAt.takeIf { skip })
        }

    /**
     * Reading a run reads everything under it in the [project] it ran in. [upTo] is the
     * run that was opened; null reads the whole automation, in every folder it runs in,
     * since the row folds them into one unread count. Not pending: the Mac echoes
     * `jobs-changed` once the watermark moves.
     */
    fun markSeen(job: AutomationJob, upTo: Long? = null, project: String? = null) {
        val c = client ?: return
        if (job.unread <= 0) return
        for (target in project?.let(::listOf) ?: job.runTargets) {
            c.markJobSeen(target, job.id, upTo)
        }
    }

    fun markAllSeen() {
        client?.markAllJobsSeen()
    }

    fun sendFollowup(
        project: String,
        jobId: String,
        at: Long,
        message: String,
        agent: String,
        model: String,
        effort: String
    ) {
        val key = automationKey(project, jobId)
        mutable.update {
            it.copy(pending = it.pending + key, followupError = it.followupError - key)
        }
        client?.sendJobFollowup(project, jobId, at, message, agent, model, effort)
    }

    /** Answer the question a job is waiting on; the first answer from any device wins. */
    fun answerQuestion(project: String, jobId: String, askId: String, answers: JsonObject) {
        beginAnswer(project, jobId)
        client?.answerJobQuestion(project, jobId, askId, answers)
    }

    /**
     * [answerQuestion] for an answer from a notification or the watch (iOS
     * `answerJobLive`), waiting up to [ms] for the Mac's word on it; null when none came.
     */
    suspend fun answerAwaiting(
        project: String,
        jobId: String,
        askId: String,
        answers: JsonObject,
        ms: Long
    ): AnswerOutcome? {
        val key = automationKey(project, jobId)
        val reply = CompletableDeferred<String?>()
        answerWaiters.remove(key)?.cancel()
        answerWaiters[key] = reply
        answerQuestion(project, jobId, askId, answers)
        return try {
            withTimeoutOrNull(ms) {
                reply.await()?.let(AnswerOutcome::Refused) ?: AnswerOutcome.Sent
            }.also { if (it == null) client?.withdraw(askId) }
        } finally {
            if (answerWaiters[key] === reply) answerWaiters.remove(key)
        }
    }

    fun dismissQuestion(project: String, jobId: String, askId: String) {
        beginAnswer(project, jobId)
        client?.dismissJobQuestion(project, jobId, askId)
    }

    private fun beginAnswer(project: String, jobId: String) {
        val key = automationKey(project, jobId)
        mutable.update { it.copy(pending = it.pending + key, askError = it.askError - key) }
    }

    /** Fetch a job's raw config body to seed the editor; a leftover body is dropped first. */
    fun loadJobConfig(project: String, jobId: String, source: String) {
        mutable.update {
            it.copy(
                jobConfigLoadingKey = automationKey(project, jobId),
                jobConfigBody = null,
                jobConfigError = null
            )
        }
        client?.requestJobConfig(project, jobId, source)
    }

    /** A new job starts from nothing. */
    fun clearJobConfig() = mutable.update { it.copy(jobConfigBody = null) }

    /**
     * Create or overwrite a job with the full YAML body the editor built. The reply
     * bumps [AutomationsState.mutationDoneToken] or sets the error; a silent Mac times out.
     */
    fun saveJob(id: String, source: String, project: String, job: JsonObject) {
        beginMutation()
        client?.saveJob(id, source, project, job)
    }

    fun deleteJob(id: String, source: String, project: String, deleteCopies: Boolean) {
        beginMutation()
        client?.deleteJob(id, source, project, deleteCopies)
    }

    fun dismissError() = mutable.update { it.copy(error = null) }

    fun dismissFollowupError(project: String, jobId: String) =
        mutable.update { it.copy(followupError = it.followupError - automationKey(project, jobId)) }

    fun dismissJobConfigError() = mutable.update { it.copy(jobConfigError = null) }

    fun dismissMutationError() = mutable.update { it.copy(mutationError = null) }

    private fun forEachTarget(
        job: AutomationJob,
        targets: List<String> = job.runTargets,
        send: (LpmClient, String) -> Unit
    ) {
        val c = client ?: return
        for (target in targets) {
            mutable.update { it.copy(pending = it.pending + automationKey(target, job.id)) }
            send(c, target)
        }
    }

    private fun beginMutation() {
        mutable.update { it.copy(mutationInFlight = true, mutationError = null) }
        timeout.arm(MUTATION, MUTATION_TIMEOUT_MS) {
            if (!state.value.mutationInFlight) return@arm
            mutable.update { it.copy(mutationInFlight = false).withFailedMutation(NO_REPLY) }
        }
    }

    private fun finishMutation(
        error: String?,
        c: LpmClient,
        done: (AutomationsState) -> AutomationsState
    ) {
        timeout.cancel(MUTATION)
        if (error != null) {
            mutable.update { it.copy(mutationInFlight = false).withFailedMutation(error) }
            return
        }
        mutable.update {
            done(it).copy(mutationInFlight = false, mutationDoneToken = it.mutationDoneToken + 1)
        }
        c.requestJobs()
    }

    private companion object {
        const val MUTATION = "job"
        const val MUTATION_TIMEOUT_MS = 20_000L

        // Signing in to each mailbox takes the Mac up to 45 seconds.
        const val MAIL_TIMEOUT_MS = 90_000L
        const val NO_MAIL_REPLY = "The Mac didn't respond."
        const val REFRESH_SETTLE_MS = 500L
        const val NO_REPLY = "The Mac didn't respond. Try again."
    }
}
