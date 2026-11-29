package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TalkPlan
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** The Talk button's requests. Only for a Mac whose `features` has "talk". */
sealed interface WireTalk {
    fun talkPlan(reqId: String, text: String): String = frame("talkPlan") {
        put("reqId", reqId)
        put("text", text)
        putJsonArray("can") { TALK_CAN.forEach { add(it) } }
    }

    fun talkRun(reqId: String, plan: TalkPlan): String = frame("talkRun") {
        put("reqId", reqId)
        putJsonObject("plan") {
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
        }
    }

    companion object {
        /** Every kind of plan this phone shows besides an agent started now. */
        val TALK_CAN = listOf("send", "steps", "when")
    }
}
