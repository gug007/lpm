package cx.lpm.mobile.feature.mac.data

/** What the person chose on a sign-in request (iOS `SignInStore.answer`). */
data class SignInAnswer(
    /**
     * "deny", "never", "self" or "allow" while it asks, "password" for a login the site
     * refused, "code" while the site asks for one, "done" or "cancel" while signing in.
     */
    val decision: String,
    /** With "allow": sets the login to Always. */
    val always: Boolean = false,
    /** The code the site asks for. */
    val code: String? = null,
    /** The account picked here, when the project has more than one. */
    val login: String? = null,
    /** The new password for a login whose own the site refused. */
    val password: String? = null
) {
    /** It has the Mac type a saved login in. */
    val signsIn: Boolean get() = decision == "allow" || decision == "password"

    override fun toString(): String = "SignInAnswer($decision)"
}
