package cx.lpm.mobile.feature.pairing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pairing by hand: the line lpm shows, sorted into its fields wherever it was typed.
 * The desktop's manualDetails.test.ts and iOS's `ManualPairingTests` hold the same cases.
 */
class ManualPairingTest {
    private val shown = EnterCodeForm("0D8B-B028", "192.168.1.40", "9000")

    private fun sorted(host: String = "", port: String = "8765", code: String = "") =
        EnterCodeForm(code, host, port).sorted

    @Test
    fun theWholeLineIsSortedOutWhereverItWasPasted() {
        val lines = listOf(
            "0D8B-B028 · 192.168.1.40:9000",
            "  0D8B-B028  ·  192.168.1.40 : 9000  ",
            "0D8B-B028·192.168.1.40:9000",
            "0D8B-B028 192.168.1.40:9000",
            "\n0D8B-B028 · 192.168.1.40:9000\n",
            "0D8B-B028\n192.168.1.40:9000",
            "Or enter manually: 0D8B-B028 · 192.168.1.40:9000"
        )
        for (line in lines) {
            assertEquals(line, shown, EnterCodeForm().editingHost(line))
            assertEquals(line, shown, EnterCodeForm().editingCode(line))
            assertTrue(line, EnterCodeForm(host = line).canPair)
        }
    }

    @Test
    fun anAddressMayCarryItsPort() {
        assertEquals(
            EnterCodeForm("ab12-cd34", "studio.local", "9000"),
            sorted(host = "studio.local:9000", code = "ab12-cd34")
        )
        assertEquals("studio.local", sorted(host = " studio.local : 9000 ").host)
        assertEquals(EnterCodeForm(host = "mini-main"), sorted(host = "mini-main"))
        assertEquals(EnterCodeForm(host = "studio.local"), sorted(host = "studio.local:"))
    }

    @Test
    fun bracketsHoldAnIpv6AddressWithOrWithoutAPort() {
        assertEquals(EnterCodeForm(host = "::1", port = "9000"), sorted(host = "[::1]:9000"))
        assertEquals(EnterCodeForm(host = "fe80::1%en0"), sorted(host = "[fe80::1%en0]"))
        assertEquals(
            EnterCodeForm("0D8B-B028", "2001:db8::1", "9000"),
            sorted(host = "0D8B-B028 · [2001:db8::1]:9000")
        )
    }

    @Test
    fun aBareIpv6AddressIsLeftWhole() {
        for (bare in listOf("::1", "fe80::1", "2001:db8::1:8766")) {
            assertEquals(EnterCodeForm(host = bare), sorted(host = bare))
            assertNull(EnterCodeForm(host = bare).badPort)
        }
    }

    @Test
    fun aPortThatCannotBeOneIsRefused() {
        for (bad in listOf("0", "70000", "99999", "web")) {
            assertEquals(bad, EnterCodeForm(host = "192.168.1.40:$bad").badPort)
            assertEquals(bad, EnterCodeForm(host = "[::1]:$bad").badPort)
            assertEquals(bad, EnterCodeForm(host = "0D8B-B028 · 192.168.1.40:$bad").badPort)
            assertEquals(bad, EnterCodeForm(host = "192.168.1.40", port = bad).badPort)
            assertFalse(EnterCodeForm("0D8B-B028", "192.168.1.40:$bad").canPair)
        }
        assertNull(EnterCodeForm(host = "192.168.1.40", port = "65535").badPort)
    }

    @Test
    fun sortingTwiceChangesNothing() {
        for (line in listOf("0D8B-B028 · 192.168.1.40:9000", "[::1]:9000", "192.168.1.40:0")) {
            assertEquals(sorted(host = line), sorted(host = line).sorted)
        }
    }

    @Test
    fun whatIsTypedIsLeftAloneUntilTheFieldIs() {
        val typed = EnterCodeForm(host = "studio:900").editingHost("studio:9000")
        assertEquals("studio:9000", typed.host)
        assertEquals(EnterCodeForm(host = "studio", port = "9000"), typed.sorted)
    }
}
