package cx.lpm.mobile.feature.notes.data

import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.mac.MacVia
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.feature.notes.composer.NoteDraft
import cx.lpm.mobile.feature.notes.liveSession
import cx.lpm.mobile.feature.notes.noteJson
import cx.lpm.mobile.feature.notes.notes
import cx.lpm.mobile.feature.notes.settle
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases of the iOS `NoteDraftTests`. */
@OptIn(ExperimentalCoroutinesApi::class)
class NoteDraftsTest {
    private val drafts = NoteDrafts()
    private val a = NoteDraftKey("mac", "web", "a")
    private val b = a.copy(chatId = "b")

    private fun NoteDrafts.write(key: NoteDraftKey, text: String) =
        edit(key) { it.copy(text = text) }

    @Test
    fun `each chat of each Mac keeps its own draft`() = runTest {
        drafts.write(a, "hello")
        assertEquals("hello", drafts.current(a).text)
        for (key in listOf(b, a.copy(project = "api"), a.copy(mac = "other"))) {
            assertEquals(NoteDraft(), drafts.current(key))
        }
        assertEquals(setOf("a"), drafts.written("mac", "web").first())
        assertTrue(drafts.written("other", "web").first().isEmpty())
        drafts.write(a, " \n")
        assertTrue("nothing to come back to", drafts.written("mac", "web").first().isEmpty())
        assertEquals("but not taken from the field", " \n", drafts.current(a).text)
    }

    @Test
    fun `a file still loading lands in the chat it was picked in`() {
        val id = drafts.reserve(a, "photo.jpg", "image/jpeg")
        drafts.write(b, "elsewhere")
        assertTrue(drafts.current(a).encoding)
        drafts.fill(a, id, byteArrayOf(1), null)
        assertArrayEquals(byteArrayOf(1), drafts.current(a).pending.single().data)
        assertTrue(drafts.current(b).pending.isEmpty())
    }

    @Test
    fun `a file over the limit is turned away with a reason`() {
        val id = drafts.reserve(a, "big.zip", "application/zip")
        drafts.refuse(a, id)
        assertFalse(drafts.current(a).hasContent)
        assertEquals(NotesStore.TOO_LARGE, drafts.current(a).warning)
    }

    @Test
    fun `the Mac taking a note lets go of that alone, and not of what came after`() {
        drafts.write(a, "first")
        for (name in listOf("1", "2")) {
            drafts.fill(a, drafts.reserve(a, name, "text/plain"), byteArrayOf(1), null)
        }
        drafts.edit(a) { it.beingSent() }
        drafts.write(a, "first and more")
        drafts.reserve(a, "3", "text/plain")
        drafts.edit(a) { it.accepted(tookText = true, files = 1) }
        assertEquals("and more", drafts.current(a).text)
        assertEquals(listOf("2", "3"), drafts.current(a).pending.map { it.name })
        drafts.edit(a) { it.accepted(tookText = false, files = 1) }
        assertEquals("and more", drafts.current(a).text)
        assertEquals(listOf("3"), drafts.current(a).pending.map { it.name })
    }

    @Test
    fun `a Mac removed from the phone takes its drafts, and its machines' too`() = runTest {
        val studio = record("studio")
        val other = record("other")
        // A machine opened through a Mac gets a new local id with every visit.
        val box = record("visit-1").copy(via = MacVia("studio", "box"))
        assertEquals(box.draftsId, box.copy(localId = "visit-2").draftsId)
        val macs = listOf(studio, other, box)
        macs.forEach { drafts.write(a.copy(mac = it.draftsId), "secret") }

        val state = MutableStateFlow(SessionState(macs = listOf(studio, other)))
        backgroundScope.launch { drafts.followRemovals(state) }
        runCurrent()
        val demo = record("demo")
        state.value = SessionState(demoMode = true, macs = listOf(demo))
        drafts.write(a.copy(mac = "demo"), "sample")
        runCurrent()
        assertTrue("Demo Mode is no removal", drafts.current(a.copy(mac = "studio")).hasContent)

        state.value = SessionState(macs = listOf(other))
        runCurrent()
        for (gone in listOf(studio, box, demo)) {
            assertEquals(NoteDraft(), drafts.current(a.copy(mac = gone.draftsId)))
        }
        assertTrue(drafts.current(a.copy(mac = "other")).hasContent)
    }

    @Test
    fun `an accepted note clears its chat's draft with the chat closed`() = runTest {
        val t = liveSession()
        val socket = t.connectReady()
        val sent = t.session.noteDraftKey("p", "c1")
        val kept = t.session.noteDraftKey("p", "c2")
        val held = t.notes.drafts
        held.write(sent, "on its way")
        held.write(kept, "not yet")
        held.edit(sent) { it.beingSent() }
        t.notes.addNote("p", "c1", "on its way")
        assertTrue("held until the Mac has it", held.current(sent).hasContent)
        socket.receive(
            """{"t":"notesAddMessage","project":"p","chatId":"c1","ok":true,"message":${noteJson(
                "n1"
            )}}"""
        )
        t.settle(0)
        assertEquals(NoteDraft(), held.current(sent))
        assertEquals("not yet", held.current(kept).text)
    }

    @Test
    fun `a draft outlives its session and goes with its chat`() = runTest {
        val t = liveSession()
        val socket = t.connectReady()
        val key = t.session.noteDraftKey("p", "c1")
        t.notes.drafts.write(key, "secret")
        t.notes.reset()
        assertEquals("secret", t.notes.drafts.current(key).text)
        t.notes.deleteChat("p", "c1")
        socket.receive("""{"t":"notesDeleteChat","project":"p","chatId":"c1","ok":true}""")
        t.settle(0)
        assertEquals(NoteDraft(), t.notes.drafts.current(key))
    }

    private fun record(id: String) =
        MacRecord(localId = id, serverId = null, name = id, hosts = emptyList(), port = 8765)
}
