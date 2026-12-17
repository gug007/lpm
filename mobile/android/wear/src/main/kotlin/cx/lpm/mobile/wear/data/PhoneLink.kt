package cx.lpm.mobile.wear.data

import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPlan
import cx.lpm.mobile.core.watch.WatchReply
import cx.lpm.mobile.core.watch.WatchRequest
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** What became of a press. */
sealed interface AnswerOutcome {
    data object Sent : AnswerOutcome

    /** Not sent, and the item is gone: nothing is left to press. */
    data class NotSent(val reason: String) : AnswerOutcome

    /** Not sent this time; its buttons still answer. */
    data class Retry(val reason: String) : AnswerOutcome
}

/**
 * lpm Link on the phone, as the watch works with it (iOS `PhoneLink`): every request goes
 * there and the phone carries it to the Mac. Until the phone answers, the list is the
 * one it left last time, saved with when it came.
 */
@Singleton
class PhoneLink @Inject constructor(
    private val phone: PhoneRequests,
    private val store: GlanceStore,
    private val wrist: WristCheck
) {
    data class Status(
        val loading: Boolean = false,
        /** Why the list couldn't be fetched just now, in a sentence. */
        val problem: String? = null
    )

    val glance: StateFlow<WatchGlance?> get() = store.glance

    private val mutableStatus = MutableStateFlow(Status())
    val status: StateFlow<Status> = mutableStatus.asStateFlow()

    suspend fun refresh() {
        if (mutableStatus.value.loading) return
        mutableStatus.update { it.copy(loading = true) }
        if (store.glance.value == null) phone.lastGlance()?.let(store::keep)
        val reply = phone.send(WatchRequest.Items)
        keep(reply)
        mutableStatus.value = Status(problem = if (reply.items == null) reply.error else null)
    }

    /** A list the phone left in the Data Layer; one asked for meanwhile comes with its reply. */
    fun received(glance: WatchGlance) {
        if (!mutableStatus.value.loading) store.keep(glance)
    }

    /**
     * Press `button` on `item`. A press that didn't go through leaves the item to press
     * again only while the phone still lists it with that button.
     */
    suspend fun answer(item: WatchItem, button: WatchButton, text: String?): AnswerOutcome {
        if (!item.demo) wrist.confirm()?.let { return AnswerOutcome.Retry(it) }
        val reply = phone.send(WatchRequest.Answer(item.id, button.id, text))
        keep(reply)
        val error = reply.error ?: return AnswerOutcome.Sent
        val offered = store.glance.value?.items.orEmpty().any { listed ->
            listed.id == item.id && listed.buttons.any { it.id == button.id }
        }
        return if (offered) AnswerOutcome.Retry(error) else AnswerOutcome.NotSent(error)
    }

    suspend fun plan(text: String): WatchReply = phone.send(WatchRequest.TalkPlan(text))

    suspend fun pick(plan: WatchPlan, option: WatchOption): WatchReply =
        phone.send(WatchRequest.TalkPick(plan.id, option.id))

    suspend fun run(plan: WatchPlan): WatchReply {
        if (!plan.demo) wrist.confirm()?.let { return WatchReply.failed(it) }
        return phone.send(WatchRequest.TalkRun(plan.id))
    }

    private fun keep(reply: WatchReply) {
        val items = reply.items ?: return
        store.keep(WatchGlance(items, System.currentTimeMillis(), reply.working, reply.noMac))
    }
}
