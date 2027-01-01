package cx.lpm.mobile.feature.projects.services

import cx.lpm.mobile.core.data.config.ProjectConfigStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.setCopyPorts
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.PortClaim
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.StaleService
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.projects.demoSession
import cx.lpm.mobile.feature.projects.settle
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ServiceEditorViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.editor(
        t: TestSession,
        key: String?,
        project: String = "storefront"
    ): ServiceEditorViewModel {
        val vm = ServiceEditorViewModel(project, key, SessionKey.Live, t.sessions)
        backgroundScope.launch { vm.uiState.collect() }
        t.settle()
        return vm
    }

    @Test
    fun `a changed form asks before it closes, one put back as it was doesn't`() = runTest {
        val t = demoSession()
        val vm = editor(t, "web")
        val port = vm.uiState.value.draft.port
        assertFalse(vm.uiState.value.unsaved)
        vm.edit { it.copy(port = "3001") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.unsaved)
        vm.edit { it.copy(port = port) }
        t.scheduler.runCurrent()
        assertFalse(vm.uiState.value.unsaved)
    }

    @Test
    fun `editing a service seeds the form from the Mac, and a save closes it`() = runTest {
        val t = demoSession()
        val vm = editor(t, "web")
        val state = vm.uiState.value
        assertFalse(state.loading)
        assertTrue(state.editing)
        assertEquals("web", state.draft.name)
        assertTrue(state.draft.cmd.isNotEmpty())
        assertEquals(listOf("api", "worker"), state.otherServices)

        vm.edit { it.copy(port = "3001") }
        vm.save()
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.saving)
        t.settle()
        assertTrue(vm.uiState.value.done)
    }

    @Test
    fun `a new service starts with the profile Start runs, and an edited one shows its own`() =
        runTest {
            val t = demoSession()
            val profiles = {
                t.store<ProjectsStore>().state.value.project("storefront")!!.profiles
            }
            assertTrue(editor(t, null).uiState.value.profiles.isEmpty())
            val config = t.store<ProjectConfigStore>()
            config.saveProfile("storefront", "default", listOf("web"), previousName = null)
            t.settle()
            config.saveProfile("storefront", "full", listOf("web", "api"), previousName = null)
            t.settle()

            val vm = editor(t, null)
            assertEquals(listOf("default", "full"), vm.uiState.value.profiles.sorted())
            assertEquals("default", vm.uiState.value.runProfile)
            assertEquals(listOf("default"), vm.uiState.value.draft.profiles)
            val first = "default"
            vm.edit { it.copy(name = "mailer", cmd = "npm run mail") }
            t.scheduler.runCurrent()
            vm.save()
            t.settle()
            assertEquals(
                listOf(first),
                profiles().filter { "mailer" in it.services }.map { it.name }
            )

            val edited = editor(t, "mailer")
            assertEquals(listOf(first), edited.uiState.value.draft.profiles)
            assertFalse(edited.uiState.value.unsaved)
            edited.edit { it.toggleProfile(first) }
            t.scheduler.runCurrent()
            edited.save()
            t.settle()
            assertTrue(profiles().none { "mailer" in it.services })
        }

    @Test
    fun `a port another service has is named, with the next one nobody has`() = runTest {
        val t = demoSession()
        val vm = editor(t, "worker")
        assertNull(vm.uiState.value.portClaim)
        vm.edit { it.copy(port = "3000") }
        t.scheduler.runCurrent()
        assertEquals(PortClaim(3000, "web", "", 3001), vm.uiState.value.portClaim)
        vm.edit { it.copy(port = "8081") }
        t.scheduler.runCurrent()
        assertEquals(PortClaim(8081, "metro", "mobile-app", 8082), vm.uiState.value.portClaim)
        assertTrue(vm.uiState.value.canSave)
        vm.edit { it.copy(port = "9999") }
        t.scheduler.runCurrent()
        assertNull(vm.uiState.value.portClaim)
    }

    @Test
    fun `a running service saved with other settings offers a restart`() = runTest {
        val t = demoSession()
        val vm = editor(t, "web")
        vm.edit { it.copy(cmd = "npm run dev:fast") }
        t.scheduler.runCurrent()
        vm.save()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertEquals(StaleService("web"), vm.uiState.value.stale)

        val same = editor(t, "web")
        same.edit { it.copy(portConflict = PortConflict.Free) }
        t.scheduler.runCurrent()
        same.save()
        t.settle()
        assertTrue(same.uiState.value.done)
        assertNull(same.uiState.value.stale)
    }

    @Test
    fun `opening a service says which of its secrets the Mac has`() = runTest {
        val vm = editor(demoSession(), "api")
        val rows = vm.uiState.value.draft.env.associate { it.key to it.value }
        assertEquals("op://Dev/Stripe/secret key", rows["STRIPE_SECRET_KEY"])
        val states = vm.secrets?.state?.value?.states.orEmpty()
        assertEquals("found", states["keychain://storefront/DATABASE_URL"]?.state)
        assertEquals("unknown", states["op://Dev/Stripe/secret key"]?.state)
    }

    @Test
    fun `a copy on its own ports edits the config's port and says where it runs`() = runTest {
        val t = demoSession()
        val projects = t.store<ProjectsStore>()
        projects.duplicateProject(projects.state.value.project("storefront")!!, DuplicateOptions())
        t.settle(3_000)
        assertNull(editor(t, "web", "storefront-2").uiState.value.runsOn)

        projects.setCopyPorts(projects.state.value.project("storefront-2")!!, true)
        t.settle()
        val state = editor(t, "web", "storefront-2").uiState.value
        assertEquals("3000", state.draft.port)
        assertEquals(3100, state.runsOn)
    }

    @Test
    fun `a new service can't save until it has a free name and a command`() = runTest {
        val t = demoSession()
        val vm = editor(t, null)
        assertFalse(vm.uiState.value.loading)
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(name = "api", cmd = "go run .") }
        t.scheduler.runCurrent()
        assertFalse(vm.uiState.value.canSave)
        vm.edit { it.copy(name = "docs") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)
    }

    @Test
    fun `a new service is saved over the placeholder an empty folder got`() = runTest {
        val t = demoSession()
        t.store<ProjectConfigStore>().createProject("notes", "~/Developer/notes")
        t.settle()
        val projects = t.store<ProjectsStore>()
        assertEquals("dev", projects.state.value.project("notes")?.placeholderService?.name)

        val vm = editor(t, null, "notes")
        assertEquals(emptyList<String>(), vm.uiState.value.otherServices)
        vm.edit { it.copy(name = "dev", cmd = "mkdocs serve") }
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canSave)
        vm.save()
        t.settle(2_000)
        val services = projects.state.value.project("notes")?.allServices
        assertEquals(listOf("dev" to "mkdocs serve"), services?.map { it.name to it.configCmd })
    }

    @Test
    fun `nothing of the placeholder is left under another name`() = runTest {
        val t = demoSession()
        t.store<ProjectConfigStore>().createProject("notes", "~/Developer/notes")
        t.settle()
        val vm = editor(t, null, "notes")
        vm.edit { it.copy(name = "docs", cmd = "mkdocs serve") }
        t.scheduler.runCurrent()
        vm.save()
        t.settle(2_000)
        val services = t.store<ProjectsStore>().state.value.project("notes")?.allServices
        assertEquals(listOf("docs"), services?.map { it.name })
    }
}
