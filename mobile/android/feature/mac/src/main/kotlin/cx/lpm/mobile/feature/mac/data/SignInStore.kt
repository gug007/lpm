package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.answerSignIn
import cx.lpm.mobile.core.data.client.requestSignInRequests
import cx.lpm.mobile.core.data.client.stopSignins
import cx.lpm.mobile.core.data.link.noun
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.core.model.next
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The `lpm signin` requests waiting on the session's Mac. */
data class SignInState(
    val requests: List<SignInRequest> = emptyList(),
    /** The request whose answer is on its way. */
    val answering: String? = null,
    val error: String? = null,
    /** Requests swiped away here; they stay open on the Mac. */
    val setAside: Set<String> = emptySet(),
    /** The Mac can stop every agent sign-in at once. */
    val canStop: Boolean = false,
    /** Stop Agent Sign-ins was picked and waits for the person to confirm it. */
    val confirmingStop: Boolean = false,
    val stopping: Boolean = false,
    /** Played once the Mac says every sign-in stopped. */
    val feedback: HapticCue? = null
) {
    /** The request the sheet shows: the oldest one not set aside. */
    val shown: SignInRequest? get() = requests.firstOrNull { it.id !in setAside }
    val waiting: Int get() = maxOf(0, requests.size - 1)
}

/**
 * The Mac owns the list and pushes it whenever it changes; this mirrors it and sends
 * the answer back (iOS `SignInStore`). An answer leaves the list alone: the Mac's next
 * list moves the request on to signing in, or takes it away. It also stops every agent
 * sign-in at once, on a Mac that offers it.
 */
class SignInStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(SignInState())
    val state: StateFlow<SignInState> = mutable.asStateFlow()

    override fun wire(client: LpmClient) {
        client.onSignInRequests = { if (client === session.client) apply(it) }
        client.onAnswerSignIn =
            { id, error -> if (client === session.client) answered(id, error) }
        client.onStopSignins =
            { changed, error -> if (client === session.client) stopped(changed, error) }
    }

    override fun reset() {
        mutable.value = SignInState()
    }

    override fun onReady(client: LpmClient) {
        val canStop = client.hostFeatures.contains(LpmClient.SIGNIN_STOP_FEATURE)
        mutable.update { it.copy(canStop = canStop) }
        if (client.hostFeatures.contains(LpmClient.SIGNIN_APPROVAL_FEATURE)) {
            client.requestSignInRequests()
        } else {
            mutable.update { it.copy(requests = emptyList()) }
        }
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(answering = null, error = null, stopping = false) }
    }

    private fun apply(list: List<SignInRequest>) {
        val open = list.map { it.id }.toSet()
        mutable.update { state ->
            val before = state.requests.associate { it.id to (it.stage to it.refusedCodes) }
            // A request swiped away comes back when the site asks for a code, or for
            // another, or waits for the person to approve the sign-in.
            val asksNow = list
                .filter { it.needsThem && before[it.id] != (it.stage to it.refusedCodes) }
                .map { it.id }
            state.copy(
                requests = list,
                setAside = (state.setAside intersect open) - asksNow.toSet(),
                answering = state.answering?.takeIf { id -> id in open }
            )
        }
    }

    private fun answered(id: String, error: String?) {
        mutable.update {
            it.copy(answering = it.answering?.takeIf { current -> current != id }, error = error)
        }
    }

    private fun stopped(changed: Int, error: String?) {
        mutable.update { it.copy(stopping = false) }
        if (error != null) {
            session.alerts.showError(error)
            return
        }
        mutable.update { it.copy(feedback = it.feedback.next(Haptic.Success)) }
        val mac = session.state.value.activeRecord?.displayName ?: "the ${session.link.noun()}"
        var notice = "Every agent browser on $mac is closed and signed out of every site."
        if (changed > 0) {
            val logins = if (changed == 1) "login" else "logins"
            notice += " $changed “Always” $logins went back to “Ask me each time”."
        }
        session.alerts.showNotice(notice)
    }

    /**
     * "deny", "self" or "allow" while it asks ([always] sets the login to Always), "code"
     * with the [code] the site asks for, "done" or "cancel" while signing in. Approving a
     * login that asks for Face ID on iOS asks for the phone's screen lock first, through
     * [ownerConfirms]; without one it can't be approved here.
     */
    fun answer(
        request: SignInRequest,
        decision: String,
        always: Boolean = false,
        code: String? = null,
        ownerConfirms: (suspend (reason: String) -> Boolean)? = null
    ) {
        mutable.update { it.copy(error = null) }
        if (decision != "allow" || request.login?.faceId != true) {
            return send(request, decision, always, code)
        }
        mutable.update { it.copy(answering = request.id) }
        session.scope.launch {
            if (ownerConfirms?.invoke("Sign ${request.who} in to ${request.site}") == true) {
                send(request, decision, always, code)
            } else {
                mutable.update { it.copy(answering = null, error = NOT_CONFIRMED) }
            }
        }
    }

    private fun send(request: SignInRequest, decision: String, always: Boolean, code: String?) {
        mutable.update { it.copy(answering = request.id) }
        session.client?.answerSignIn(
            id = request.id,
            decision = decision,
            always = always,
            code = code
        )
    }

    /** Stop Agent Sign-ins asks first; the menu closes as it's picked. */
    fun askToStop() {
        mutable.update { it.copy(confirmingStop = true) }
    }

    fun cancelStop() {
        mutable.update { it.copy(confirmingStop = false) }
    }

    /** Stop everything on the Mac, after the person said yes. */
    fun stopEverything() {
        mutable.update { it.copy(confirmingStop = false, stopping = true) }
        session.client?.stopSignins()
    }

    fun setAside(request: SignInRequest) {
        mutable.update { it.copy(setAside = it.setAside + request.id) }
    }

    companion object {
        /** iOS: "Face ID didn't confirm it." */
        const val NOT_CONFIRMED = "The screen lock didn't confirm it."
    }
}
