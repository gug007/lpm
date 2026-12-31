package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * The saved login the Mac would sign the agent in with (iOS `SignInLogin`). Its
 * password stays on the Mac.
 */
data class SignInLogin(
    val username: String,
    /** "ask", "touchId" (the phone's screen lock here), "always" or "self". */
    val rule: String,
    /** "none", "key" (an authenticator key the Mac keeps) or "ask". */
    val code: String,
    val shared: Boolean,
    val canFill: Boolean,
    /** Email, banking and the like: Always warns first. */
    val sensitive: Boolean,
    /** The paired Mac that keeps it, when not the Mac this phone talks to. */
    val keptOn: String = "",
    /**
     * The site it signs in through when that isn't the one asked for: the Google or
     * GitHub sign-in behind an app's "Continue with …".
     */
    val via: String = "",
    /** Which of the request's accounts it is. Empty from an older Mac. */
    val id: String = "",
    /** The project that shares it, when that's another one. */
    val owner: String = "",
    /** Unix seconds: when the Mac last signed an agent in here with it. */
    val lastUsed: Long = 0,
    /** The site just refused its password, and a new one can be saved from here. */
    val wrongPassword: Boolean = false
) {
    /** Approving it asks for the phone's screen lock first (Face ID on iOS). */
    val faceId: Boolean get() = rule == "touchId"

    /** "Saved login · Studio Mac · via accounts.google.com + authenticator code". */
    fun source(mac: String): String {
        val kept = "${if (shared) "Shared" else "Saved"} login · ${keptOn.ifEmpty { mac }}"
        val line = if (via.isEmpty()) kept else "$kept · via $via"
        return if (code == "key") "$line + authenticator code" else line
    }

    /** "saas-app’s login · used 1d ago", under the name in the menu of accounts. */
    fun about(project: String, nowSeconds: Long): String {
        val whose = when {
            !shared -> "$project’s login"
            owner.isEmpty() -> "Shared login"
            else -> "Shared by $owner"
        }
        return if (lastUsed > 0) "$whose · used ${relativeAgo(lastUsed, nowSeconds)}" else whose
    }

    companion object {
        fun parse(o: JsonObject): SignInLogin? {
            val username = o.string("username") ?: return null
            return SignInLogin(
                username = username,
                rule = o.string("rule") ?: "ask",
                code = o.string("code") ?: "none",
                shared = o.bool("shared") ?: false,
                canFill = o.bool("canFill") ?: false,
                sensitive = o.bool("sensitive") ?: false,
                keptOn = o.string("keptOn").orEmpty(),
                via = o.string("via").orEmpty(),
                id = o.string("id").orEmpty(),
                owner = o.string("owner").orEmpty(),
                lastUsed = o.long("lastUsed") ?: 0,
                wrongPassword = o.bool("wrongPassword") ?: false
            )
        }
    }
}
