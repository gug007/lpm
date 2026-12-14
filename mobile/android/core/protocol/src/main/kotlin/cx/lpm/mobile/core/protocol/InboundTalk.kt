package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkTab
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings

/**
 * One `talkPlan` reply: the plan, the answer to a question, or why there is neither.
 * [unsupported] marks a request a plan can't carry out, as opposed to a failure worth
 * another try.
 */
data class TalkPlanReply(
    val reqId: String,
    val plan: TalkPlan?,
    val candidates: List<String>,
    /** The agents' tabs open on the Mac, which a send plan may be changed to. */
    val tabs: List<TalkTab> = emptyList(),
    val error: String,
    val unsupported: Boolean,
    val answer: TalkAnswer? = null
) : Inbound

/** One `talkRun` reply. [error] is null once the Mac has started the plan. */
data class TalkRunReply(val reqId: String, val error: String?) : Inbound

private const val REFUSED = "The Mac couldn't do it."

internal val talkParsers = parsers {
    put("talkPlan") { o ->
        val plan = if (o.ok) o.obj("plan")?.let(TalkPlan::parse) else null
        TalkPlanReply(
            reqId = o.str("reqId"),
            plan = plan,
            candidates = o.strings("candidates").orEmpty(),
            tabs = o.objects("tabs").orEmpty().mapNotNull(TalkTab::parse),
            error = o.string("error") ?: REFUSED,
            unsupported = !o.ok && o.bool("unsupported") == true,
            answer = if (o.ok && plan == null) o.obj("answer")?.let(TalkAnswer::parse) else null
        )
    }
    put("talkRun") { o -> TalkRunReply(reqId = o.str("reqId"), error = o.failure(REFUSED)) }
}
