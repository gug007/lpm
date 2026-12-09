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
    val via: String = ""
) {
    /** Approving it asks for the phone's screen lock first (Face ID on iOS). */
    val faceId: Boolean get() = rule == "touchId"

    /** "Saved login · Studio Mac · via accounts.google.com + authenticator code". */
    fun source(mac: String): String {
        val kept = "${if (shared) "Shared" else "Saved"} login · ${keptOn.ifEmpty { mac }}"
        val line = if (via.isEmpty()) kept else "$kept · via $via"
        return if (code == "key") "$line + authenticator code" else line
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
                via = o.string("via").orEmpty()
            )
        }
    }
}
