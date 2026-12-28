package cx.lpm.mobile.core.push.watch

import android.content.Context
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.AnswerOutcome
import cx.lpm.mobile.core.model.isAnswerTooLong
import cx.lpm.mobile.core.push.AnswerHandler
import cx.lpm.mobile.core.push.R
import cx.lpm.mobile.core.watch.WatchReply
import cx.lpm.mobile.core.watch.WatchRequest
import cx.lpm.mobile.core.watch.WatchWire
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * lpm Link on the phone, answering lpm Link on the watch ([WatchRequest], iOS
 * `WatchLink`): who needs you, a button pressed, Talk. An answer goes exactly as the same
 * button on the notification would, through [AnswerHandler], so it reaches the Mac the
 * same way and leaves the notification as that leaves it. The watch's request may start
 * the app in the background, with no live session at all.
 */
@Singleton
class WatchLink @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val feed: WatchFeed,
    private val handler: AnswerHandler,
    private val talk: WatchTalk,
    @param:ApplicationScope private val scope: CoroutineScope
) {
    /** Answers one request from the watch with `reply`'s bytes. */
    fun respond(request: ByteArray, reply: (ByteArray) -> Unit) {
        scope.launch { reply(WatchWire.encode(handle(request))) }
    }

    internal suspend fun handle(bytes: ByteArray): WatchReply {
        val request = WatchWire.request(bytes)
            ?: return WatchReply.failed(context.getString(R.string.watch_update_phone))
        return when (request) {
            WatchRequest.Items -> listed()

            is WatchRequest.Answer -> {
                val error = answer(request)
                listed().copy(error = error)
            }

            is WatchRequest.TalkPlan -> talk.plan(request.text)

            is WatchRequest.TalkRun -> talk.run(request.plan)

            is WatchRequest.TalkPick -> talk.pick(request.plan, request.option)
        }
    }

    private suspend fun listed(): WatchReply {
        val glance = feed.listed()
        return WatchReply(items = glance.items, working = glance.working, noMac = glance.noMac)
    }

    /** Presses the button; null once the Mac took the answer, else why not. */
    private suspend fun answer(request: WatchRequest.Answer): String? {
        val press = WatchPress.of(request.action)
        val writes = (press as? WatchPress.Answer)?.action == AgentAnswerAction.Input
        if (writes && isAnswerTooLong(request.text.orEmpty())) {
            return context.getString(R.string.answer_too_long)
        }
        if (isAgentItem(request.item)) return answerAgent(request)
        val shown = feed.shown().firstOrNull { it.id == request.item }
            ?: return context.getString(R.string.watch_answered_already)
        if (request.asked != null && request.asked != WatchItems.asked(shown.alert)) {
            return context.getString(R.string.watch_question_changed)
        }
        if (press == null || shown.buttons.none { it.id == request.action }) {
            return context.getString(R.string.watch_button_gone)
        }
        val words = request.text?.trim()?.takeIf { it.isNotEmpty() }
        val pressed = press.request(shown.alert, shown.id, words)
        if (pressed.answer == null && pressed.jobAnswer == null) {
            return context.getString(R.string.watch_write_first)
        }
        val outcome = handler.send(pressed, notice = !WatchFeed.isDemo(shown.id))
        pressed.answer?.let { note(outcome, it) }
        return failure(outcome)
    }

    /** The same for an agent that waits without a notification. */
    private suspend fun answerAgent(request: WatchRequest.Answer): String? {
        val agent = feed.agents().waiting.firstOrNull { it.itemId == request.item }
            ?: return context.getString(R.string.watch_answered_already)
        val ask = agent.row.ask
        if (request.asked != null && ask != null && request.asked != asked(ask)) {
            return context.getString(R.string.watch_question_changed)
        }
        val button = ask?.let(context::waitingButtons)
            ?.firstOrNull { it.id == request.action }
            ?: return context.getString(R.string.watch_button_gone)
        val press = WatchPress.of(request.action) as? WatchPress.Answer
        val answer = press?.to(agent, request.text?.trim())
            ?: return context.getString(
                if (button.written) R.string.watch_write_first else R.string.watch_button_gone
            )
        val outcome = handler.send(answer)
        note(outcome, answer)
        return failure(outcome)
    }

    private fun note(outcome: AnswerOutcome?, answer: AgentAnswer) {
        if (outcome == AnswerOutcome.Sent) feed.answered(answer)
    }

    private fun failure(outcome: AnswerOutcome?): String? = when (outcome) {
        null, AnswerOutcome.Sent -> null

        is AnswerOutcome.Refused -> outcome.error

        AnswerOutcome.UnknownMac -> context.getString(R.string.answer_unknown_mac)

        is AnswerOutcome.Unreachable -> context.getString(
            R.string.watch_unreachable,
            outcome.macName ?: context.getString(R.string.answer_your_mac)
        )
    }
}
