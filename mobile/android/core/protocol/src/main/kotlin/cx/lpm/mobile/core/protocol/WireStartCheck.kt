package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.put

/** What's missing before a start. Only for a Mac whose `features` has "startCheck". */
sealed interface WireStartCheck {
    fun startCheck(project: String, profile: String): String = frame("startCheck") {
        put("project", project)
        put("profile", profile)
    }

    fun startFix(project: String, profile: String, id: String): String = frame("startFix") {
        put("project", project)
        put("profile", profile)
        put("id", id)
    }
}
