package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The account a new tab starts on. */
class NewTabAccountsTest {
    private val accounts = NewTabAccounts(
        tool = "claude",
        own = "work",
        choices = listOf(
            NewTabAccounts.Choice("default", "Main login", null, null, true),
            NewTabAccounts.Choice("work", "Work", null, null, true),
            NewTabAccounts.Choice("side", "Side", "Not signed in", null, false)
        )
    )

    @Test
    fun `nothing picked is the project's own`() {
        assertEquals("work", accounts.current(null))
        assertNull(accounts.launch(null))
        assertNull(accounts.launch(SessionAccount("claude", "work")))
    }

    @Test
    fun `a pick is for this agent while the account is there`() {
        val main = SessionAccount("claude", "default")
        assertEquals(main, accounts.launch(main))
        assertNull(accounts.launch(SessionAccount("codex", "default")))
        assertNull(accounts.launch(SessionAccount("claude", "side")))
        assertNull(accounts.launch(SessionAccount("claude", "gone")))
    }
}
