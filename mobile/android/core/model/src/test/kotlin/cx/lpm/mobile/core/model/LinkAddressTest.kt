package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class LinkAddressTest {
    @Test
    fun `an address keeps the brackets it opened`() {
        for (whole in listOf(
            "https://en.wikipedia.org/wiki/Mercury_(planet)",
            "http://localhost:3000/items/[id]"
        )) {
            assertEquals(whole, linkAddress(whole))
        }
    }

    @Test
    fun `what closes the words around it is left out`() {
        assertEquals("https://lpm.cx", linkAddress("https://lpm.cx)."))
        assertEquals(
            "https://en.wikipedia.org/wiki/Mercury_(planet)",
            linkAddress("https://en.wikipedia.org/wiki/Mercury_(planet)).")
        )
        assertEquals("https://lpm.cx", linkAddress("https://lpm.cx**"))
    }
}
