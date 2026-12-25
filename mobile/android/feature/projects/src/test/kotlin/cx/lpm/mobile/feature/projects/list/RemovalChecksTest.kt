package cx.lpm.mobile.feature.projects.list

import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.ScreenStores
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RemovalChecksTest {
    @Test
    fun `a Mac that never answers leaves the copy unknown`() = runTest {
        val t = TestSession(this, ScreenStores)
        val removal = RemovalChecks(t.store(), t.store(), backgroundScope)
        suspend fun check() = removal.checks.first().getValue("web-2")

        removal.start(listOf("web-2"))
        t.settle()
        assertTrue(check().checking)
        assertFalse(check().isUnknown)
        t.settle(GIVES_UP_MS)
        assertTrue(check().failed)
        assertTrue(check().isUnknown)
    }
}

private const val GIVES_UP_MS = 25_000L
