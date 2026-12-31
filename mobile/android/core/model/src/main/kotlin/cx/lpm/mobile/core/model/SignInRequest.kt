package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * An agent's `lpm signin` waiting on the person: a site the project's agent browser is
 * signed out of, the agent's reason, and the saved login the Mac would type in (iOS
 * `SignInRequest`). Only from a Mac whose `features` has "signinApproval".
 */
data class SignInRequest(
    val id: String,
    val agent: String,
    val project: String,
    val site: String,
    val url: String,
    val reason: String,
    /** "lpm" for the agent browser, "my-chrome" for the person's own Chrome. */
    val browser: String,
    /**
     * "asking"; "filling" while the Mac types the login in, "code" while the site asks
     * for a code, "approving" while it waits for the person to approve the sign-in;
     * "signingIn" once the person signs in themselves.
     */
    val stage: String,
    val login: SignInLogin? = null,
    /** Why the Mac couldn't sign in by itself, when it tried. */
    val note: String = "",
    /**
     * The paired computer whose agent asks: a server the Mac signs in from afar with a
     * login it keeps, or another Mac it drives. Empty for the Mac's own agents.
     */
    val machine: String = "",
    /**
     * The person can sign in themselves on [machine] (a Mac), though not from here. Never
     * on a server, which has no screen.
     */
    val signInThere: Boolean = false,
    /**
     * The page it asks to open, for the card: no scheme, and "…" for a value that looks
     * like a secret. Empty from an older Mac.
     */
    val address: String = "",
    /** How many codes the site has refused; [note] says so of the last one. */
    val refusedCodes: Int = 0,
    /** While the Mac types the login in: Cancel still stops it. */
    val canCancel: Boolean = false,
    /**
     * Every login the project may use for the site, [login] included, when it has more
     * than one. Empty from an older Mac.
     */
    val accounts: List<SignInLogin> = emptyList(),
    /** "never" is an answer the Mac takes: not an older one. */
    val canNever: Boolean = false
) {
    val who: String get() = agent.ifEmpty { "An agent" }
    val waiter: String get() = agent.ifEmpty { "The agent" }
    val asking: Boolean get() = stage == "asking"
    val signingIn: Boolean get() = stage == "signingIn"
    val approving: Boolean get() = stage == "approving"
    val filling: Boolean get() = stage == "filling"

    /** The page it asks to open, when that says more than the site. */
    val page: String get() = if (address == site) "" else address

    /** The site asks the person for something only they can give. */
    val needsThem: Boolean get() = stage == "code" || approving
    val inMyChrome: Boolean get() = browser == "my-chrome"

    /** Another computer's agent: the site opens there, not on this Mac. */
    val elsewhere: Boolean get() = machine.isNotEmpty()

    /** The Mac can type a saved login in when the person approves. */
    val fillable: Boolean
        get() = asking && login?.canFill == true && login.rule != "self"

    /** The site refused the login's password: a new one can be saved and tried here. */
    val needsPassword: Boolean get() = asking && login?.wrongPassword == true

    /** The Mac types a login in once the person answers. */
    val types: Boolean get() = fillable || needsPassword

    /**
     * The request with the account picked here as its login. What the Mac says of the
     * login it tried isn't about another one.
     */
    fun withAccount(id: String?): SignInRequest {
        val picked = accounts.firstOrNull { it.id == id }
        return if (picked == null || id == login?.id) this else copy(login = picked, note = "")
    }

    /**
     * The way from the agent's ask to signed in, as the Mac's card draws it (desktop
     * `signInSteps`): the Mac typing a saved login in, or the person signing in
     * themselves, with the code or approval the site asks for on the way. Null when
     * nobody can sign the agent in from here.
     */
    val track: SignInTrack?
        get() {
            val fills = filling || needsThem || types
            if (asking && !fills && elsewhere && !signInThere) return null
            val extra = when {
                stage == "code" -> SignInStep.Code
                approving -> SignInStep.Approve
                fills && login?.code == "ask" -> SignInStep.Code
                else -> null
            }
            val steps = listOfNotNull(
                SignInStep.Asked,
                if (fills) SignInStep.LpmTypes else SignInStep.YouSignIn,
                extra,
                SignInStep.SignedIn
            )
            return SignInTrack(
                steps,
                if (asking) {
                    0
                } else if (needsThem) {
                    2
                } else {
                    1
                }
            )
        }

    val title: String
        get() = when (stage) {
            "signingIn" -> "Signing in to $site"
            "filling" -> "Signing ${agent.ifEmpty { "the agent" }} in to $site"
            "code" -> "Enter the sign-in code"
            "approving" -> "Approve the sign-in"
            else -> "$who wants to sign in to $site"
        }

    /** Where the site opens on the Mac. */
    val place: String get() = if (inMyChrome) "your Chrome" else "the agent browser"

    companion object {
        fun parse(o: JsonObject): SignInRequest? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            return SignInRequest(
                id = id,
                agent = o.string("agent").orEmpty(),
                project = o.string("project").orEmpty(),
                site = o.string("site").orEmpty(),
                url = o.string("url").orEmpty(),
                reason = o.string("reason").orEmpty(),
                browser = o.string("browser") ?: "lpm",
                stage = o.string("stage") ?: "asking",
                login = o.obj("login")?.let(SignInLogin::parse),
                note = o.string("note").orEmpty(),
                machine = o.string("machine").orEmpty(),
                signInThere = o.bool("signInThere") ?: false,
                address = o.string("address").orEmpty(),
                refusedCodes = o.int("refusedCodes") ?: 0,
                canCancel = o.bool("canCancel") ?: false,
                accounts = o.objects("accounts").orEmpty().mapNotNull(SignInLogin::parse),
                canNever = o.bool("canNever") ?: false
            )
        }
    }
}
