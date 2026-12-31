package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.FakeSocket
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.mac.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SignInStoreTest {
    private val TestSession.signin: SignInStore get() = store()

    private fun TestScope.signInSession(): TestSession =
        TestSession(this, setOf(SessionStore.Factory(::SignInStore)))

    private fun TestSession.ready(offered: Boolean = true): FakeSocket = connectReady(
        features = if (offered) listOf(LpmClient.SIGNIN_APPROVAL_FEATURE) else emptyList()
    )

    private fun request(id: String, stage: String = "asking", browser: String = "lpm") =
        """{"id":"$id","agent":"Codex","project":"storefront","site":"console.acme.dev",""" +
            """"url":"https://console.acme.dev","reason":"Publish the 2.4 release notes",""" +
            """"browser":"$browser","stage":"$stage"}"""

    @Test
    fun `a Mac that offers it is asked for its requests, and signing in keeps the request`() =
        runTest {
            val t = signInSession()
            val socket = t.ready()
            assertEquals(1, socket.sentOf("signinRequests").size)

            socket.receive("""{"t":"signinRequests","requests":[${request("s1")}]}""")
            t.settle()
            val shown = t.signin.state.value.shown!!
            assertEquals("Codex wants to sign in to console.acme.dev", shown.title)
            assertEquals("the agent browser", shown.place)
            assertFalse(shown.signingIn)

            t.signin.answer(shown, SignInAnswer("self"))
            t.settle()
            val sent = socket.sentOf("answerSignin").single()
            assertEquals("s1", sent.string("id"))
            assertEquals("self", sent.string("decision"))
            assertEquals("s1", t.signin.state.value.answering)

            socket.receive("""{"t":"answerSignin","id":"s1","ok":true}""")
            socket.receive(
                """{"t":"signinRequests","requests":[${request("s1", "signingIn", "my-chrome")}]}"""
            )
            t.settle()
            val signingIn = t.signin.state.value.shown!!
            assertNull(t.signin.state.value.answering)
            assertEquals("Signing in to console.acme.dev", signingIn.title)
            assertEquals("your Chrome", signingIn.place)

            socket.receive("""{"t":"signinRequests","requests":[]}""")
            t.settle()
            assertNull(t.signin.state.value.shown)
        }

    @Test
    fun `a Mac without it is never asked`() = runTest {
        val t = signInSession()
        val socket = t.ready(offered = false)
        assertTrue(socket.sentOf("signinRequests").isEmpty())
    }

    @Test
    fun `a refused answer says why and a swiped request stays waiting on the Mac`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        socket.receive(
            """{"t":"signinRequests","requests":[${request("s1")},${request("s2")}]}"""
        )
        t.settle()
        val first = t.signin.state.value.shown!!
        assertEquals(1, t.signin.state.value.waiting)

        t.signin.answer(first, SignInAnswer("deny"))
        socket.receive(
            """{"t":"answerSignin","id":"s1","ok":false,"error":"that request is gone"}"""
        )
        t.settle()
        assertEquals("that request is gone", t.signin.state.value.error)

        t.signin.setAside(first)
        assertEquals("s2", t.signin.state.value.shown?.id)
        assertEquals(2, t.signin.state.value.requests.size)
    }

    private fun withLogin(id: String, rule: String, stage: String = "asking") =
        """{"id":"$id","agent":"Codex","project":"storefront","site":"console.acme.dev",""" +
            """"stage":"$stage","login":{"username":"dev@acme.dev","rule":"$rule",""" +
            """"code":"ask","shared":false,"canFill":true,"sensitive":false}}"""

    @Test
    fun `approving sends Always, and a code goes to the Mac`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        socket.receive("""{"t":"signinRequests","requests":[${withLogin("s1", "ask")}]}""")
        t.settle()
        val shown = t.signin.state.value.shown!!
        assertTrue(shown.fillable)

        t.signin.answer(shown, SignInAnswer("allow", always = true))
        t.settle()
        val allow = socket.sentOf("answerSignin").single()
        assertEquals("allow", allow.string("decision"))
        assertEquals(true, allow.bool("always"))

        socket.receive(
            """{"t":"signinRequests","requests":[${withLogin("s1", "ask", "code")}]}"""
        )
        t.settle()
        t.signin.answer(t.signin.state.value.shown!!, SignInAnswer("code", code = "482913"))
        t.settle()
        val code = socket.sentOf("answerSignin").last()
        assertEquals("code", code.string("decision"))
        assertEquals("482913", code.string("code"))
        assertNull(code.bool("always"))
    }

    @Test
    fun `a screen lock login is approved only once the owner confirms`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        socket.receive("""{"t":"signinRequests","requests":[${withLogin("s1", "touchId")}]}""")
        t.settle()
        val shown = t.signin.state.value.shown!!
        var asked: String? = null

        t.signin.answer(shown, SignInAnswer("allow"), ownerConfirms = {
            asked = it
            false
        })
        t.settle()
        assertEquals("Sign Codex in to console.acme.dev", asked)
        assertTrue(socket.sentOf("answerSignin").isEmpty())
        assertEquals(SignInStore.NOT_CONFIRMED, t.signin.state.value.error)
        assertNull(t.signin.state.value.answering)

        t.signin.answer(shown, SignInAnswer("allow"))
        t.settle()
        assertTrue(socket.sentOf("answerSignin").isEmpty())

        t.signin.answer(shown, SignInAnswer("allow"), ownerConfirms = { true })
        t.settle()
        assertEquals("allow", socket.sentOf("answerSignin").single().string("decision"))
        assertNull(t.signin.state.value.error)
    }

    @Test
    fun `a swiped request shows again when the site asks for a code`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        socket.receive("""{"t":"signinRequests","requests":[${withLogin("s9", "ask")}]}""")
        t.settle()
        t.signin.setAside(t.signin.state.value.shown!!)
        assertNull(t.signin.state.value.shown)

        socket.receive(
            """{"t":"signinRequests","requests":[${withLogin("s9", "ask", "filling")}]}"""
        )
        t.settle()
        assertNull(t.signin.state.value.shown)

        socket.receive(
            """{"t":"signinRequests","requests":[${withLogin("s9", "ask", "code")}]}"""
        )
        t.settle()
        assertEquals("s9", t.signin.state.value.shown?.id)
    }

    @Test
    fun `a swiped request shows again when the site refuses a code`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        val code = withLogin("s11", "ask", "code")
        socket.receive("""{"t":"signinRequests","requests":[$code]}""")
        t.settle()
        t.signin.setAside(t.signin.state.value.shown!!)
        socket.receive("""{"t":"signinRequests","requests":[$code]}""")
        t.settle()
        assertNull(t.signin.state.value.shown)

        val refused = code.replace(""""stage"""", """"refusedCodes":1,"stage"""")
        socket.receive("""{"t":"signinRequests","requests":[$refused]}""")
        t.settle()
        assertEquals("s11", t.signin.state.value.shown?.id)
    }

    @Test
    fun `a swiped request shows again when the site waits for approval`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        socket.receive(
            """{"t":"signinRequests","requests":[${withLogin("s10", "ask", "code")}]}"""
        )
        t.settle()
        t.signin.setAside(t.signin.state.value.shown!!)
        assertNull(t.signin.state.value.shown)

        socket.receive(
            """{"t":"signinRequests","requests":[${withLogin("s10", "ask", "approving")}]}"""
        )
        t.settle()
        assertEquals("s10", t.signin.state.value.shown?.id)
    }

    @Test
    fun `stopping every sign-in asks first, then says what the Mac did`() = runTest {
        val t = signInSession()
        val socket = t.connectReady(features = listOf(LpmClient.SIGNIN_STOP_FEATURE))
        val signin = t.signin
        assertTrue(signin.state.value.canStop)
        assertTrue(socket.sentOf("signinRequests").isEmpty())

        signin.askToStop()
        assertTrue(signin.state.value.confirmingStop)
        signin.cancelStop()
        assertFalse(signin.state.value.confirmingStop)
        assertTrue(socket.sentOf("stopSignins").isEmpty())

        signin.askToStop()
        signin.stopEverything()
        t.settle()
        assertEquals(1, socket.sentOf("stopSignins").size)
        assertFalse(signin.state.value.confirmingStop)
        assertTrue(signin.state.value.stopping)

        socket.receive("""{"t":"stopSignins","ok":true,"changed":2}""")
        t.settle()
        assertFalse(signin.state.value.stopping)
        assertEquals(Haptic.Success, signin.state.value.feedback?.haptic)
        assertEquals(
            "Every agent browser on Studio Mac is closed and signed out of every site. " +
                "2 “Always” logins went back to “Ask me each time”.",
            t.session.alerts.alerts.value.notice
        )

        signin.stopEverything()
        socket.receive("""{"t":"stopSignins","ok":true,"changed":1}""")
        t.settle()
        assertEquals(
            "Every agent browser on Studio Mac is closed and signed out of every site. " +
                "1 “Always” login went back to “Ask me each time”.",
            t.session.alerts.alerts.value.notice
        )
        assertEquals(2, signin.state.value.feedback?.seq)

        signin.stopEverything()
        socket.receive("""{"t":"stopSignins","ok":true,"changed":0}""")
        t.settle()
        assertEquals(
            "Every agent browser on Studio Mac is closed and signed out of every site.",
            t.session.alerts.alerts.value.notice
        )
    }

    @Test
    fun `a refused stop says why, and a Mac without it offers no stop`() = runTest {
        val t = signInSession()
        val socket = t.connectReady(features = listOf(LpmClient.SIGNIN_STOP_FEATURE))
        t.signin.stopEverything()
        socket.receive("""{"t":"stopSignins","ok":false,"error":"The keychain is locked."}""")
        t.settle()
        assertFalse(t.signin.state.value.stopping)
        assertNull(t.signin.state.value.feedback)
        assertNull(t.session.alerts.alerts.value.notice)
        assertEquals("The keychain is locked.", t.session.alerts.alerts.value.actionError)

        val older = signInSession()
        older.ready()
        assertFalse(older.signin.state.value.canStop)
    }

    @Test
    fun `the demo Mac stops its sign-ins and puts its one Always login back on Ask`() = runTest {
        val t = signInSession()
        t.enterDemo()
        t.settle(1_000)
        assertTrue(t.signin.state.value.canStop)

        t.signin.stopEverything()
        t.settle(500)
        assertTrue(t.signin.state.value.stopping)
        t.settle(200)
        assertFalse(t.signin.state.value.stopping)
        assertEquals(
            "Every agent browser on Demo Mac is closed and signed out of every site. " +
                "1 “Always” login went back to “Ask me each time”.",
            t.session.alerts.alerts.value.notice
        )
    }

    @Test
    fun `a picked account's own rule asks for the screen lock, for a new password too`() = runTest {
        val t = signInSession()
        val socket = t.ready()
        val dev = """{"id":"dev","username":"dev","rule":"ask","canFill":true}"""
        val qa = """{"id":"qa","username":"qa","rule":"touchId","wrongPassword":true}"""
        socket.receive(
            """{"t":"signinRequests","requests":[{"id":"s1","site":"linear.app",""" +
                """"stage":"asking","login":$dev,"accounts":[$dev,$qa]}]}"""
        )
        t.settle()
        val shown = t.signin.state.value.shown!!.withAccount("qa")
        val answer = SignInAnswer("password", login = "qa", password = "n3w")
        t.signin.answer(shown, answer, ownerConfirms = { false })
        t.settle()
        assertTrue(socket.sentOf("answerSignin").isEmpty())

        t.signin.answer(shown, answer, ownerConfirms = { true })
        t.settle()
        val sent = socket.sentOf("answerSignin").single()
        assertEquals("password", sent.string("decision"))
        assertEquals("qa", sent.string("login"))
        assertEquals("n3w", sent.string("password"))
        assertFalse(answer.toString().contains("n3w"))
    }
}
