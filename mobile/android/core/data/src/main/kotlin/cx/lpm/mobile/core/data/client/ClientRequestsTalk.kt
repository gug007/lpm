package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.TalkFocus
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.protocol.Wire
import cx.lpm.mobile.core.protocol.WireTalk

// The Talk button: a sentence for the Mac to plan, and the plan it approved to run.

/** The sheet's sentence, or a change to [current], with what the phone has open. */
fun LpmClient.talkPlan(reqId: String, text: String, focus: TalkFocus, current: TalkPlan? = null) =
    send(Wire.talkPlan(reqId, text, focus = focus, current = current))

/** lpm Link on the watch's sentence, asking only for what the watch shows. */
fun LpmClient.watchTalkPlan(reqId: String, text: String) =
    send(Wire.talkPlan(reqId, text, can = WireTalk.WATCH_TALK_CAN))

/**
 * Live only: a plan approved before the link dropped must not run by itself once the
 * link is back.
 */
fun LpmClient.talkRun(reqId: String, plan: TalkPlan) = sendLive(Wire.talkRun(reqId, plan))
