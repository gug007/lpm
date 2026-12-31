package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.mac.DiskStore
import cx.lpm.mobile.core.data.push.DiskNotice
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.mac.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DiskStoreTest {
    private val TestSession.disk: DiskStore get() = store()
    private val notice = DiskNotice("Studio is low on disk space", "21 GB is free.")
    private val low = """{"low":true,"free":14200000000,""" +
        """"comesBack":{"bytes":37200000000,"groups":[]}}"""

    private fun session(scope: TestScope) =
        TestSession(scope, setOf(SessionStore.Factory(::DiskStore)))

    @Test
    fun `a Mac that can free space is asked how its disk is`() = runTest {
        val t = session(this)
        val socket = t.connectReady(features = listOf(LpmClient.DISK_CLEAN_FEATURE))
        t.settle()
        assertEquals(1, socket.sentOf("disk").size)
        socket.receive("""{"t":"disk","state":$low}""")
        t.settle()
        assertEquals("Free 37.2 GB…", t.disk.state.value.disk?.button)

        t.disk.clean()
        t.settle()
        assertEquals(1, socket.sentOf("diskClean").size)
        assertTrue(t.disk.state.value.isGoing)
    }

    @Test
    fun `a refusal shows and the state it carries applies`() = runTest {
        val t = session(this)
        val socket = t.connectReady(features = listOf(LpmClient.DISK_CLEAN_FEATURE))
        t.disk.clean()
        socket.receive("""{"t":"diskClean","ok":false,"error":"Busy.","state":$low}""")
        t.settle()
        val state = t.disk.state.value
        assertFalse(state.isGoing)
        assertEquals("Busy.", state.error)
        assertTrue(state.disk!!.low)
    }

    @Test
    fun `a tapped notification opens the sheet only while the disk is still low`() = runTest {
        val t = session(this)
        val socket = t.connectReady(features = listOf(LpmClient.DISK_CLEAN_FEATURE))
        t.settle()
        t.disk.openTapped(notice)
        t.settle()
        assertFalse(t.disk.state.value.sheetOpen)
        socket.receive("""{"t":"disk","state":$low}""")
        t.settle()
        assertTrue(t.disk.state.value.sheetOpen)

        t.disk.close()
        t.disk.openTapped(notice)
        socket.receive("""{"t":"disk","state":{"low":false}}""")
        socket.receive("""{"t":"disk","state":$low}""")
        t.settle()
        assertFalse(t.disk.state.value.sheetOpen)
        assertNull(t.disk.state.value.notice)
    }

    @Test
    fun `an older Mac shows its own words without a button`() = runTest {
        val t = session(this)
        val socket = t.connectReady(features = emptyList())
        t.disk.openTapped(notice)
        t.settle()
        assertTrue(socket.sentOf("disk").isEmpty())
        assertNull(t.disk.state.value.disk)
        assertEquals(notice, t.disk.state.value.notice)
        t.disk.closeNotice()
        assertNull(t.disk.state.value.notice)
    }
}
