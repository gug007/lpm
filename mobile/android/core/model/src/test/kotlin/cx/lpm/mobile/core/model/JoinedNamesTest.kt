package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class JoinedNamesTest {
    @Test
    fun `names are listed as English joins them`() {
        assertEquals("build-box", joinedNames(listOf("build-box")))
        assertEquals("a and b", joinedNames(listOf("a", "b")))
        assertEquals("a, b, and c", joinedNames(listOf("a", "b", "c")))
    }
}
