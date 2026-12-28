package cx.lpm.mobile.core.data.outbox

import cx.lpm.mobile.core.data.agents.agentAsks
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.LpmClientFactory
import cx.lpm.mobile.core.data.client.historySaveDraft
import cx.lpm.mobile.core.data.client.requestTerminals
import cx.lpm.mobile.core.data.client.todoRunInTab
import cx.lpm.mobile.core.data.link.HostProber
import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.mac.CredentialStore
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.MacStore
import cx.lpm.mobile.core.data.mac.ThisDevice
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.push.MacErrand
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.KeptPrompt
import cx.lpm.mobile.core.model.TerminalInfo
import java.time.Clock
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Sends the prompts kept for every Mac that answers (iOS `AppModel.sendKeptPrompts`):
 * the live one over its link while the app is open, any other, or all of them from the
 * background, over a short link of its own. `announce` tells how one went where the tab
 * itself may be off screen, with why when it didn't go. Runs on the main thread.
 */
@Singleton
class KeptPromptsSender @Inject constructor(
    private val session: MacSession,
    private val outbox: PromptOutbox,
    private val prefs: AppPreferences,
    private val credentials: CredentialStore,
    private val macStore: MacStore,
    private val clock: Clock,
    clients: LpmClientFactory,
    prober: HostProber,
    device: ThisDevice
) {
    /** One prompt's news: sent, or with why it wasn't. */
    data class News(val prompt: KeptPrompt, val serverId: String?, val failure: String? = null)

    private val errand = MacErrand(clients, prober, credentials, device.name)

    suspend fun sendWaiting(announce: (News) -> Unit) {
        // WorkManager may have started the process.
        if (!prefs.isLoaded) prefs.load()
        if (!credentials.isLoaded) credentials.load()
        if (session.state.value.demoMode) return
        outbox.sweeping { sweep(announce) }
    }

    private suspend fun sweep(announce: (News) -> Unit) {
        outbox.dropStale()
        val macs = macStore.loadRecords().associateBy { it.localId }
        for (prompt in outbox.waiting.filter { it.overdue(clock.millis()) }) {
            val mac = macs[prompt.mac]
            val noun = mac?.noun ?: "computer"
            stop(News(prompt, mac?.serverId, "Your $noun didn't answer for a week."), announce)
        }
        // All at once: one that's off would hold up the others for as long as it's dialed.
        coroutineScope {
            for ((id, prompts) in outbox.waiting.groupBy { it.mac }) {
                val mac = macs[id]
                when {
                    mac == null -> outbox.forget(id)

                    id == session.state.value.activeMacId && session.foreground.value ->
                        launch { sendLive(prompts.filterNot(::typesSoon), mac, announce) }

                    mac.via == null -> launch { sendOnErrand(prompts, mac, announce) }
                }
            }
        }
    }

    /**
     * Its terminal is on screen with nothing asked there, and it hasn't waited long: it's
     * typed in there once the screen is back, as if it had just been sent.
     */
    private fun typesSoon(prompt: KeptPrompt): Boolean =
        session.store<TerminalsStore>().screens.current(prompt.terminal) != null &&
            !session.agentAsks(prompt.project, prompt.terminal) &&
            clock.millis() - prompt.queuedAt < QueuedAction.LIFETIME_MS

    private suspend fun sendLive(
        prompts: List<KeptPrompt>,
        mac: MacRecord,
        announce: (News) -> Unit
    ) {
        val client = session.client ?: return
        if (!session.state.value.isReady || client.isVerifying) return
        val terminals = session.store<TerminalsStore>()
        send(prompts, mac, client, { terminals.state.value.terminals[it].orEmpty() }, announce)
    }

    private suspend fun sendOnErrand(
        prompts: List<KeptPrompt>,
        mac: MacRecord,
        announce: (News) -> Unit
    ) = coroutineScope {
        val tabs = mutableMapOf<String, List<TerminalInfo>>()
        var exchange: Job? = null
        errand.run<Unit>(mac, ERRAND_MS) { client, done ->
            client.onTerminals = { project, list -> tabs[project] = list }
            client.onPromptAnswer = outbox::answered
            exchange = launch {
                send(prompts, mac, client, { tabs[it].orEmpty() }, announce)
                // The last frames leave before the link closes.
                delay(LAST_FRAMES_MS)
                done(Unit)
            }
        }
        exchange?.cancel()
    }

    private suspend fun send(
        prompts: List<KeptPrompt>,
        mac: MacRecord,
        client: LpmClient,
        tabs: (String) -> List<TerminalInfo>,
        announce: (News) -> Unit
    ) {
        // A Mac without the queue takes them in the terminal, once its tab is opened.
        if (LpmClient.QUEUED_PROMPTS_FEATURE !in client.hostFeatures) return
        val opened = mutableSetOf<String>()
        for (prompt in prompts) {
            var answer = outbox.ask(prompt, client)
            if (answer is PromptOutbox.Answer.Refused && opened.add(prompt.project)) {
                client.requestTerminals(prompt.project)
                delay(TABS_RETURN_MS)
                answer = outbox.ask(prompt, client)
            }
            val open = tabs(prompt.project).firstOrNull {
                it.id == prompt.terminal || it.tabKey == prompt.tab
            }
            when (answer) {
                PromptOutbox.Answer.None -> return

                PromptOutbox.Answer.Taken -> {
                    noteTodoSent(prompt, open?.id ?: prompt.terminal, client)
                    outbox.remove(prompt.id)
                    if (!session.foreground.value) announce(News(prompt, mac.serverId))
                }

                is PromptOutbox.Answer.Refused -> if (open != null) {
                    stop(News(prompt, mac.serverId, answer.reason), announce)
                } else {
                    client.historySaveDraft(
                        ConversationAgentsTray.typed(prompt.text),
                        prompt.project,
                        id = null,
                        label = prompt.label,
                        images = null,
                        draft = prompt.draft
                    )
                    outbox.remove(prompt.id)
                    announce(News(prompt, mac.serverId, TAB_CLOSED))
                }
            }
        }
    }

    private fun stop(news: News, announce: (News) -> Unit) {
        outbox.fail(news.prompt.id, news.failure.orEmpty())
        announce(news)
    }

    private fun noteTodoSent(prompt: KeptPrompt, terminal: String, client: LpmClient) {
        val todo = prompt.todo ?: return
        if (client === session.client) {
            session.stores.filterIsInstance<TodosStore>().firstOrNull()?.noteSent(todo, terminal)
        } else if (LpmClient.TODO_RUN_IN_TAB_FEATURE in client.hostFeatures) {
            client.todoRunInTab(todo, prompt.agent, terminal)
        }
    }

    private companion object {
        const val ERRAND_MS = 60_000L

        // Opening a project on the Mac brings its tabs back, which takes a moment.
        const val TABS_RETURN_MS = 4_000L
        const val LAST_FRAMES_MS = 500L
        const val TAB_CLOSED =
            "Its tab is closed. The prompt is in the project's History, under Drafts."
    }
}
