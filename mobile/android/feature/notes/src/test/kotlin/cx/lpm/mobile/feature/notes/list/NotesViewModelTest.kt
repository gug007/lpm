package cx.lpm.mobile.feature.notes.list

import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.model.NoteMessage
import cx.lpm.mobile.core.navigation.NotesKey
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.core.testing.keepCollecting
import cx.lpm.mobile.feature.notes.data.noteDraftKey
import cx.lpm.mobile.feature.notes.demoSession
import cx.lpm.mobile.feature.notes.notes
import cx.lpm.mobile.feature.notes.settle
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class NotesViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.notebook(t: TestSession, project: String = "storefront"): NotesViewModel {
        val vm = NotesViewModel(NotesKey(project), t.sessions, t.clock)
        keepCollecting(vm.uiState)
        vm.open()
        return vm
    }

    @Test
    fun `the chats load under a spinner, newest activity first`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        assertEquals(NotesOverlay.Loading, vm.uiState.value.overlay)
        t.settle()
        val state = vm.uiState.value
        assertEquals(NotesOverlay.None, state.overlay)
        assertEquals(listOf("Checkout redesign", "Ideas", "General"), state.chats.map { it.title })
        // The demo stamps by the wall clock, the screen reads the test's: only the shape holds.
        assertTrue(state.chats.all { it.time.isNotEmpty() })
        assertFalse(state.searching)
    }

    @Test
    fun `searching lists hits, then says when nothing matches`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        vm.setSearch("payment mock")
        vm.runSearch()
        assertEquals(NotesOverlay.Loading, vm.uiState.value.overlay)
        t.settle()
        var state = vm.uiState.value
        assertTrue(state.searching)
        assertEquals("Checkout redesign", state.hits.single().hit.chatTitle)
        assertEquals(NotesOverlay.None, state.overlay)

        vm.setSearch("zebra")
        vm.runSearch()
        t.settle()
        state = vm.uiState.value
        assertTrue(state.hits.isEmpty())
        assertEquals(NotesOverlay.NoResults("zebra"), state.overlay)

        vm.setSearch("")
        vm.runSearch()
        state = vm.uiState.value
        assertFalse(state.searching)
        assertEquals(3, state.chats.size)
    }

    @Test
    fun `a search finds the other projects' notes too, named as the list names them`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        vm.setSearch("rate limit bug")
        vm.runSearch()
        t.settle()
        assertTrue(vm.uiState.value.others.isEmpty())
        vm.setSearch("bug")
        vm.runSearch()
        t.settle()
        val state = vm.uiState.value
        val other = state.others.single()
        assertEquals("api-gateway", other.hit.project)
        assertEquals(
            t.store<ProjectsStore>().state.value.projectLabel("api-gateway"),
            other.projectLabel
        )
        assertEquals(NotesOverlay.None, state.overlay)
    }

    @Test
    fun `a chat with something unsent is marked, and a deleted note leaves the hits`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        val ideas = vm.uiState.value.chats.first { it.title == "Ideas" }.chat.id
        t.notes.drafts.edit(t.session.noteDraftKey("storefront", ideas)) { it.copy(text = "hi") }
        t.settle(0)
        assertEquals(listOf("Ideas"), vm.uiState.value.chats.filter { it.draft }.map { it.title })

        vm.setSearch("payment mock")
        vm.runSearch()
        t.settle()
        val hit = vm.uiState.value.hits.single().hit
        t.notes.deletes.remove(
            "storefront",
            NoteMessage(hit.id, hit.chatId, hit.ts, "", editedAt = null, attachments = null)
        )
        t.settle(0)
        assertTrue(vm.uiState.value.hits.isEmpty())
        assertEquals(1, vm.uiState.value.deleting)
        vm.undoDelete()
        t.settle(0)
        assertEquals(hit.id, vm.uiState.value.hits.single().hit.id)
    }

    @Test
    fun `a new chat is announced once to open`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        vm.create("Launch plan")
        assertTrue(vm.uiState.value.creating)
        t.settle()
        val created = vm.uiState.value.created
        assertEquals("Launch plan", created?.title)
        assertFalse(vm.uiState.value.creating)
        vm.consumeCreated()
        assertNull(vm.uiState.value.created)
    }

    @Test
    fun `a project with no notebook gets an empty General chat`() = runTest {
        val t = demoSession()
        val vm = notebook(t, project = "blog")
        t.settle()
        assertEquals(listOf("General"), vm.uiState.value.chats.map { it.title })
    }

    @Test
    fun `a pinned chat leads the list until it is unpinned`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        assertTrue(vm.uiState.value.canPin)
        val general = vm.uiState.value.chats.last().chat
        vm.setPinned(general, true)
        t.settle()
        var chats = vm.uiState.value.chats
        assertEquals(listOf("General", "Checkout redesign", "Ideas"), chats.map { it.title })
        assertTrue(chats.first().chat.pinned)

        vm.setPinned(chats.first().chat, false)
        t.settle()
        chats = vm.uiState.value.chats
        assertEquals(listOf("Checkout redesign", "Ideas", "General"), chats.map { it.title })
    }

    @Test
    fun `a failed rename shows in the banner until dismissed`() = runTest {
        val t = demoSession()
        val vm = notebook(t)
        t.settle()
        val chat = vm.uiState.value.chats.first().chat
        vm.delete(chat)
        t.settle()
        vm.rename(chat, "Gone")
        t.settle()
        assertEquals("That chat is no longer on your Mac.", vm.uiState.value.chatError)
        vm.dismissError()
        assertNull(vm.uiState.value.chatError)
    }
}
