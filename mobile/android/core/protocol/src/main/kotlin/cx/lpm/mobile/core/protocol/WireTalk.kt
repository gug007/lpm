package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TalkFocus
import cx.lpm.mobile.core.model.TalkPlan
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** The Talk button's requests. Only for a Mac whose `features` has "talk". */
sealed interface WireTalk {
    /**
     * A sentence to plan, or with [current] (a Mac whose `features` has "talkChange")
     * a change to the plan shown. [can] names what the asker shows; [focus] what the
     * phone has open.
     */
    fun talkPlan(
        reqId: String,
        text: String,
        can: List<String> = TALK_CAN,
        focus: TalkFocus? = null,
        current: TalkPlan? = null
    ): String = frame("talkPlan") {
        put("reqId", reqId)
        put("text", text)
        putJsonArray("can") { can.forEach { add(it) } }
        focus?.let {
            putJsonObject("focus") {
                put("project", it.project)
                put("tab", it.tab)
            }
        }
        current?.let { put("current", talkPlanJson(it)) }
    }

    fun talkRun(reqId: String, plan: TalkPlan): String = frame("talkRun") {
        put("reqId", reqId)
        put("plan", talkPlanJson(plan))
    }

    companion object {
        /** Every kind of plan this phone shows besides an agent started now. */
        val TALK_CAN = listOf("send", "steps", "when", "parts", "answer", "model")

        /** What lpm Link on the watch shows: no plans of several, models or changes. */
        val WATCH_TALK_CAN = listOf("send", "steps", "when", "answer")
    }
}

/** A whole plan as `talkRun` takes it; the optional fields are left out when empty. */
private fun talkPlanJson(plan: TalkPlan): JsonObject = buildJsonObject {
    put("kind", plan.kind.wire)
    put("project", plan.project)
    put("where", plan.place.wire)
    put("agent", plan.agent)
    put("prompt", plan.prompt)
    put("label", plan.label)
    put("tab", plan.tab)
    put("when", plan.whenRun.wire)
    put("at", plan.at)
    put("repeat", plan.repeat.wire)
    putJsonArray("steps") {
        plan.steps.forEach { step ->
            addJsonObject {
                put("do", step.verb.wire)
                put("project", step.project)
                putJsonArray("services") { step.services.forEach { add(it) } }
                put("action", step.action)
                put("label", step.label)
            }
        }
    }
    putNonEmpty("model", plan.model)
    putNonEmpty("effort", plan.effort)
    if (plan.parts.isNotEmpty()) {
        putJsonArray("parts") {
            plan.parts.forEach { add(talkPlanJson(it)) }
        }
    }
    if (plan.candidates.isNotEmpty()) putStrings("candidates", plan.candidates)
}
