package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EnvSecretTest {
    @Test
    fun `a reference is told from a value`() {
        assertEquals(
            EnvSecret(EnvSecret.Store.OnePassword, "Dev › Stripe › secret key"),
            EnvSecret.of(" op://Dev/Stripe/secret key ")
        )
        assertEquals(
            "Dev › Login › one-time password",
            EnvSecret.of("op://Dev/Login/one-time password?attribute=otp")?.place
        )
        assertEquals(EnvSecret.Store.Keychain, EnvSecret.of("keychain://shop/KEY")?.store)
        for (plain in listOf("", "3000", "https://op.example", "see op://x/y/z")) {
            assertNull(plain, EnvSecret.of(plain))
        }
        assertEquals("keychain://shop/KEY", EnvSecret.keychainReference("shop", " KEY "))
    }

    @Test
    fun `typing is told from a paste`() {
        assertTrue(EnvSecret.isTyped("op://", "op:/"))
        assertTrue(EnvSecret.isTyped("op:/", "op://"))
        assertFalse(EnvSecret.isTyped("op://Dev/Stripe/key", ""))
    }

    @Test
    fun `the last turn's heading names the agent and when`() {
        val turn = LastTurn("one", "two", 1_000_000, "claude", running = true, files = emptyList())
        assertEquals("Claude Code’s turn, still going", turn.heading(1_300))
        assertEquals("Claude Code’s turn, 5m ago", turn.copy(running = false).heading(1_300))
        assertEquals("The turn, just now", turn.copy(running = false, agent = "").heading(1_010))
    }
}
