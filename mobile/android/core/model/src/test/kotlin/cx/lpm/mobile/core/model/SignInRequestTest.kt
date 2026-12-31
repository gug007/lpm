package cx.lpm.mobile.core.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SignInRequestTest {
    private fun request(json: String): SignInRequest =
        SignInRequest.parse(Json.parseToJsonElement(json).jsonObject)!!

    @Test
    fun `reads the saved login the Mac would type in`() {
        val request = request(
            """{"id":"s3","agent":"Codex","project":"storefront","site":"console.acme.dev",
                "stage":"asking","login":{"username":"dev@acme.dev","rule":"touchId","code":"key",
                "shared":false,"canFill":true,"sensitive":false},"note":""}"""
        )
        assertTrue(request.fillable)
        assertEquals("dev@acme.dev", request.login?.username)
        assertTrue(request.login?.faceId == true)
        assertEquals("Saved login · Studio + authenticator code", request.login?.source("Studio"))
    }

    @Test
    fun `can't approve a login the Mac couldn't type`() {
        val failed = request(
            """{"id":"s4","site":"github.com","stage":"asking","login":{"username":"dev",
                "rule":"ask","code":"none","shared":true,"canFill":false},
                "note":"lpm couldn't sign in by itself: the site didn't take the password; it may have changed."}"""
        )
        assertFalse(failed.fillable)
        assertEquals("Shared login · Studio", failed.login?.source("Studio"))
        val through = request(
            """{"id":"s4","site":"notes.acme.dev","login":{"username":"dev@gmail.com",
                "rule":"ask","code":"key","canFill":true,"via":"accounts.google.com"}}"""
        )
        assertEquals(
            "Saved login · Studio · via accounts.google.com + authenticator code",
            through.login?.source("Studio")
        )
        assertEquals(
            "lpm couldn't sign in by itself: the site didn't take the password; it may have changed.",
            failed.note
        )
        val never = request(
            """{"id":"s5","site":"github.com","login":{"username":"dev","rule":"self","canFill":true}}"""
        )
        assertFalse(never.fillable)
        assertFalse(request("""{"id":"s6","site":"github.com"}""").fillable)
    }

    @Test
    fun `reads the page, the refused codes and whether it can still be cancelled`() {
        val r = request(
            """{"id":"s12","site":"github.com","address":"github.com/acme/app/settings",
                "stage":"filling","canCancel":true,"refusedCodes":1}"""
        )
        assertEquals("github.com/acme/app/settings", r.page)
        assertTrue(r.canCancel)
        assertEquals(1, r.refusedCodes)
        assertEquals(
            "",
            request("""{"id":"s13","site":"github.com","address":"github.com"}""").page
        )
        val older = request("""{"id":"s14","site":"github.com","stage":"filling"}""")
        assertEquals("", older.page)
        assertFalse(older.canCancel)
    }

    @Test
    fun `names filling and the code step`() {
        assertEquals(
            "Signing Codex in to github.com",
            request("""{"id":"s7","agent":"Codex","site":"github.com","stage":"filling"}""").title
        )
        assertEquals(
            "Enter the sign-in code",
            request("""{"id":"s8","site":"github.com","stage":"code"}""").title
        )
        assertEquals(
            "Approve the sign-in",
            request("""{"id":"s8","site":"github.com","stage":"approving"}""").title
        )
    }

    @Test
    fun `a server's request names the server`() {
        val server =
            request("""{"id":"s9","project":"api","site":"github.com","machine":"build-box"}""")
        assertTrue(server.elsewhere)
        assertFalse(server.signInThere)
        assertEquals("build-box", server.machine)
        assertFalse(request("""{"id":"s10","site":"github.com"}""").elsewhere)
    }

    @Test
    fun aPairedMacsRequestKeepsItsLoginThere() {
        val r = request(
            """{"id":"s11","project":"web","site":"github.com","machine":"Studio",""" +
                """"signInThere":true,"login":{"username":"dev","rule":"ask","code":"key",""" +
                """"canFill":true,"keptOn":"Studio"}}"""
        )
        assertTrue(r.elsewhere)
        assertTrue(r.signInThere)
        assertEquals("Saved login · Studio + authenticator code", r.login?.source("Laptop"))
    }

    @Test
    fun `tracks the way to signed in`() {
        val saved = """"login":{"username":"dev","rule":"ask","code":"ask","canFill":true}"""
        val typed = listOf(SignInStep.Asked, SignInStep.LpmTypes, SignInStep.SignedIn)
        val self = listOf(SignInStep.Asked, SignInStep.YouSignIn, SignInStep.SignedIn)
        assertEquals(
            SignInTrack(
                listOf(SignInStep.Asked, SignInStep.LpmTypes, SignInStep.Code, SignInStep.SignedIn),
                0
            ),
            request("""{"id":"t1","site":"a.dev","stage":"asking",$saved}""").track
        )
        assertEquals(
            SignInTrack(
                listOf(
                    SignInStep.Asked,
                    SignInStep.LpmTypes,
                    SignInStep.Approve,
                    SignInStep.SignedIn
                ),
                2
            ),
            request("""{"id":"t2","site":"a.dev","stage":"approving",$saved}""").track
        )
        assertEquals(
            SignInTrack(typed, 1),
            request("""{"id":"t3","site":"a.dev","stage":"filling"}""").track
        )
        assertEquals(
            SignInTrack(self, 1),
            request("""{"id":"t4","site":"a.dev","stage":"signingIn"}""").track
        )
        assertNull(request("""{"id":"t5","site":"a.dev","machine":"build-box"}""").track)
        assertEquals(
            self,
            request("""{"id":"t6","site":"a.dev","machine":"Studio","signInThere":true}""")
                .track?.steps
        )
    }

    private val dev =
        """{"id":"dev","username":"dev@acme.dev","rule":"ask","canFill":false,""" +
            """"wrongPassword":true,"lastUsed":1000}"""
    private val qa = """{"id":"qa","username":"qa@acme.dev","rule":"touchId","canFill":true}"""
    private val ops =
        """{"id":"ops","username":"ops@acme.dev","canFill":true,"shared":true,"owner":"docs"}"""

    @Test
    fun picksAnotherAccountTheProjectMayUse() {
        val request = request(
            """{"id":"s16","site":"linear.app","login":$dev,"accounts":[$dev,$qa,$ops],""" +
                """"canNever":true,"note":"linear.app didn’t take the saved password."}"""
        )
        assertTrue(request.canNever)
        assertTrue(request.needsPassword)
        assertFalse(request.fillable)
        assertEquals(SignInStep.LpmTypes, request.track?.steps?.get(1))
        listOf(null, "dev", "gone").forEach { assertEquals(request, request.withAccount(it)) }
        val picked = request.withAccount("qa")
        assertEquals("qa@acme.dev", picked.login?.username)
        assertEquals("", picked.note)
        assertTrue(picked.fillable)
        assertFalse(picked.needsPassword)
    }

    @Test
    fun saysWhoseEachAccountIsAndWhenItWasUsed() {
        val logins = request(
            """{"id":"s17","site":"linear.app","accounts":[$dev,$qa,$ops]}"""
        ).accounts
        assertEquals(
            listOf("saas-app’s login · used 1d ago", "saas-app’s login", "Shared by docs"),
            logins.map { it.about("saas-app", 1000 + 86_400) }
        )
    }

    @Test
    fun anOlderMacOffersNoAccountsAndNoNever() {
        val request = request(
            """{"id":"s18","site":"linear.app","login":{"username":"dev","canFill":true}}"""
        )
        assertTrue(request.accounts.isEmpty())
        assertFalse(request.canNever)
        assertFalse(request.needsPassword)
    }
}
