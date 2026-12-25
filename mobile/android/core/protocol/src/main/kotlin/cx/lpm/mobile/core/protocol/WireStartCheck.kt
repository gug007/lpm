package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.put

/** What's missing before a start. Only for a Mac whose `features` has "startCheck". */
sealed interface WireStartCheck {
    /** [service] asks about that one's ports alone, and needs "startCheckService". */
    fun startCheck(project: String, profile: String, service: String = ""): String =
        frame("startCheck") {
            put("project", project)
            put("profile", profile)
            if (service.isNotEmpty()) put("service", service)
        }

    fun startFix(project: String, profile: String, id: String): String = frame("startFix") {
        put("project", project)
        put("profile", profile)
        put("id", id)
    }
}
