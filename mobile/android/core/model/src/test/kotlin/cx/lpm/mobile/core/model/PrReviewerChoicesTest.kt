package cx.lpm.mobile.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class PrReviewerChoicesTest {
    private fun asked(vararg logins: String) =
        PrReviewerChoices(logins.toList(), emptyList(), emptyList())

    @Test
    fun `fresh reviewers keep what was changed by hand`() {
        val old = asked("ana", "ben")
        val new = asked("ben", "cy")
        assertEquals(setOf("ben", "cy"), new.keeping(null, null))
        assertEquals(setOf("ben", "cy"), new.keeping(setOf("ana", "ben"), old))
        assertEquals(setOf("ben", "cy", "dee"), new.keeping(setOf("ana", "ben", "dee"), old))
        assertEquals(setOf("cy"), new.keeping(setOf("ana"), old))
    }
}
