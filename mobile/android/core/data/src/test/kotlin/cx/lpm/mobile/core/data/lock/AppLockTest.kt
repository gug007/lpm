package cx.lpm.mobile.core.data.lock

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.testing.InMemoryDataStore
import cx.lpm.mobile.core.data.testing.SchedulerClock
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AppLockTest {
    private class Owner : OwnerCheck {
        var answer = CompletableDeferred(true)

        override fun available(strong: Boolean) = true

        override suspend fun check(reason: String, strong: Boolean) = answer.await()
    }

    private val owner = Owner()

    private fun TestScope.lock() = AppLock(
        AppPreferences(InMemoryDataStore(), backgroundScope),
        SchedulerClock(testScheduler)
    ).also { it.attach(owner) }

    @Test
    fun `what waits for lpm to open runs only once its owner unlocked it`() = runTest {
        val lock = lock()
        lock.setEnabled(true)
        lock.onBackground()
        testScheduler.advanceTimeBy(5_000)

        // The widget's intent arrives before the app is back on screen, and locked.
        var opened = false
        backgroundScope.launch {
            lock.opened()
            opened = true
        }
        runCurrent()
        assertFalse(opened)

        owner.answer = CompletableDeferred()
        lock.onForeground(backgroundScope)
        runCurrent()
        assertFalse(opened)

        owner.answer.complete(true)
        runCurrent()
        assertTrue(opened)
    }

    @Test
    fun `without the lock it's open as soon as it's on screen`() = runTest {
        val lock = lock()
        lock.onBackground()
        testScheduler.advanceTimeBy(5_000)
        val opened = backgroundScope.async { lock.opened() }
        runCurrent()
        assertFalse(opened.isCompleted)
        lock.onForeground(backgroundScope)
        runCurrent()
        assertTrue(opened.isCompleted)
    }
}
