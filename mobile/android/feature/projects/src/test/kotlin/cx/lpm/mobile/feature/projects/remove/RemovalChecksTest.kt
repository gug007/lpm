package cx.lpm.mobile.feature.projects.remove

import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.ScreenStores
import cx.lpm.mobile.feature.projects.project
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RemovalChecksTest {
    @Test
    fun `a Mac that never answers holds Remove for a while, and leaves the copy unknown`() =
        runTest {
            val t = TestSession(this, ScreenStores)
            val copy = project("web-2", parent = "web")
            val removal = RemovalChecks(t.store(), t.store(), listOf(copy))
            suspend fun look() = removal.look.first()

            removal.start(backgroundScope)
            t.settle(0)
            assertTrue(look().copies.single().checking)
            assertFalse(look().copies.single().isUnknown)
            assertTrue(look().holds)
            t.settle(PATIENCE_MS)
            assertTrue(look().copies.single().checking)
            assertFalse(look().holds)
            t.settle(GIVES_UP_MS)
            assertTrue(look().copies.single().failed)
            assertTrue(look().copies.single().isUnknown)
            assertFalse(look().holds)
        }
}

private const val PATIENCE_MS = 10_500L
private const val GIVES_UP_MS = 25_000L
