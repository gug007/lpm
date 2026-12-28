package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.outbox.KeptPromptsStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.KeptPrompt
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

/**
 * A prompt sent while the Mac wasn't connected. It waits above the composer, as a
 * Start or Stop waits on its project, and goes in once the Mac sends the terminal's
 * screen again; after [QueuedAction.LIFETIME_MS] it stops waiting, an agent's after
 * [KeptPrompt.LIFETIME_MS]. Kept in step with iOS's `WaitingPrompt`.
 */
data class WaitingPrompt(
    val text: String,
    val queuedAt: Long,
    val expired: Boolean = false,
    val id: String = UUID.randomUUID().toString(),
    /** The to-do it is, if any, which runs once it goes in. */
    val todo: String? = null,
    /** The saved draft it was opened from, if any, which leaves Drafts once it goes in. */
    val draft: String? = null,
    /** It's an agent's, kept on the phone ([KeptPromptsStore]). */
    val kept: Boolean = false
) {
    internal constructor(prompt: KeptPrompt) : this(
        text = prompt.text,
        queuedAt = prompt.queuedAt,
        expired = prompt.failure != null,
        id = prompt.id,
        todo = prompt.todo,
        draft = prompt.draft,
        kept = true
    )
}

/**
 * Sends the terminal's waiting prompts, oldest first, once the Mac sends its screen
 * again, after a moment for the page to apply it (which turns on the running
 * program's bracketed paste) before the paste lands. One whose agent [asks] something by
 * then goes back in the field, as it would be taken for the answer. [onSent] does what a
 * send from the field does: history, the slash menu's Most used, the prompt to recall.
 */
internal class ComposerWaiting(
    private val store: ComposerStore?,
    private val terminals: TerminalsStore?,
    private val kept: KeptPromptsStore?,
    private val target: ComposerTarget,
    private val scope: CoroutineScope,
    private val linkReady: () -> Boolean,
    /** What the agents do is the Mac's word on it now, not the one kept from before. */
    private val listed: () -> Boolean,
    private val asks: () -> Boolean,
    private val onAsked: () -> Unit,
    private val onSent: (text: String, draft: String?) -> Unit
) {
    private val termId = target.termId
    private val project = target.project

    init {
        terminals?.let { t ->
            scope.launch {
                t.screensSent.filter { it == termId }.collect {
                    delay(AFTER_SCREEN_MS)
                    send()
                }
            }
        }
        if (store != null && kept != null) {
            scope.launch {
                kept.prompts(termId, project).collect { list ->
                    store.update { s ->
                        val here = s.waiting.filterNot { it.kept }
                        s.copy(
                            waiting = (here + list.map(::WaitingPrompt)).sortedBy {
                                it.queuedAt
                            }
                        )
                    }
                }
            }
        }
    }

    /** A send that couldn't go out now: true when it waits for the Mac instead. */
    fun queueIfAway(text: String, todo: String? = null, draft: String? = null): Boolean {
        val store = store ?: return false
        if (terminals?.promptCanWait(termId) != true) return false
        val shell = ComposerShell.runsAsShell(terminals.state.value.cli(target), text)
        if (!shell && kept?.keep(text, termId, project, target.label, todo, draft) == true) {
            return true
        }
        val prompt = WaitingPrompt(text, store.now(), todo = todo, draft = draft)
        store.update { it.copy(waiting = it.waiting + prompt) }
        armExpiry(store, prompt.id)
        return true
    }

    /**
     * Take a prompt back into the field, after anything typed there since; [asWritten], without
     * what asks Claude to pass it on.
     */
    fun edit(id: String, asWritten: Boolean = false): Boolean {
        val store = store ?: return false
        val prompt = store.current.waiting.firstOrNull { it.id == id } ?: return false
        if (prompt.kept && kept?.take(id) != true) return false
        drop(store, id)
        store.takeBack(if (asWritten) ConversationAgentsTray.typed(prompt.text) else prompt.text)
        store.nameTodo(prompt.todo)
        store.tie(prompt.draft)
        return true
    }

    fun retry(id: String) {
        val store = store ?: return
        val again = store.current.waiting.firstOrNull { it.id == id } ?: return
        store.update { s ->
            s.copy(
                waiting = s.waiting.map {
                    if (it.id == id) it.copy(expired = false, queuedAt = store.now()) else it
                }
            )
        }
        if (again.kept) kept?.retry(id) else armExpiry(store, id)
        send()
    }

    // While the link is up but a check or the screen is still on its way, try again
    // shortly; the link coming back sends the screen again in any case.
    private fun send() {
        val store = store ?: return
        while (true) {
            val prompt = store.current.waiting.firstOrNull {
                !it.expired && !(it.kept && kept?.leavesToOutbox(it.id, termId, project) != false)
            } ?: return
            val known = listed()
            if (known && asks()) {
                if (!edit(prompt.id, asWritten = true)) return
                onAsked()
                continue
            }
            if (!known || terminals?.submit(termId, prompt.text, todo = prompt.todo) != true) {
                if (linkReady()) {
                    scope.launch {
                        delay(RETRY_MS)
                        send()
                    }
                }
                return
            }
            if (prompt.kept) kept?.take(prompt.id)
            drop(store, prompt.id)
            onSent(prompt.text, prompt.draft)
        }
    }

    private fun drop(store: ComposerStore, id: String) =
        store.update { it.copy(waiting = it.waiting.filterNot { w -> w.id == id }) }

    private fun armExpiry(store: ComposerStore, id: String) {
        store.scope.launch {
            delay(QueuedAction.LIFETIME_MS)
            store.update { s ->
                s.copy(
                    waiting = s.waiting.map {
                        val due = store.now() - it.queuedAt >= QueuedAction.LIFETIME_MS - 1_000
                        if (it.id == id && due) it.copy(expired = true) else it
                    }
                )
            }
        }
    }

    private companion object {
        const val AFTER_SCREEN_MS = 500L
        const val RETRY_MS = 1_000L
    }
}
