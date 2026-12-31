package cx.lpm.mobile.feature.config.add

import cx.lpm.mobile.core.data.config.ProjectConfigStore
import cx.lpm.mobile.core.model.SshFault
import cx.lpm.mobile.core.model.SshQuestion
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.config.demoProject
import cx.lpm.mobile.feature.config.demoSession
import cx.lpm.mobile.feature.config.settle
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AddProjectViewModelTest {
    @get:Rule
    val main = MainDispatcherRule()

    private fun TestScope.form(t: TestSession): AddProjectViewModel {
        val vm = AddProjectViewModel(t.sessions)
        backgroundScope.launch { vm.uiState.collect() }
        t.settle()
        return vm
    }

    @Test
    fun `a picked folder names the project, and Create adds it`() = runTest {
        val t = demoSession()
        val vm = form(t)
        assertFalse(vm.uiState.value.canCreate)
        vm.pickLocalRoot("/Users/demo/Developer/playground")
        t.scheduler.runCurrent()
        assertEquals("playground", vm.uiState.value.draft.name)
        assertTrue(vm.uiState.value.canCreate)
        vm.create()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertNotNull(t.demoProject("playground"))
    }

    @Test
    fun `a typed name sticks through later picks and mode changes`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.editName("My Site")
        vm.pickLocalRoot("/Users/demo/Projects")
        vm.selectMode(AddProjectMode.Clone)
        vm.editCloneUrl("https://github.com/acme/web-shop.git")
        t.scheduler.runCurrent()
        assertEquals("My Site", vm.uiState.value.draft.name)
        assertFalse(vm.uiState.value.canCreate)
        vm.pickCloneParent("/Users/demo/Projects")
        t.scheduler.runCurrent()
        assertTrue(vm.uiState.value.canCreate)
    }

    @Test
    fun `a pasted git clone command fills in the address and its branch`() = runTest {
        val vm = form(demoSession())
        vm.selectMode(AddProjectMode.Clone)
        vm.editCloneUrl("git clone -b next github.com/acme/web-shop")
        val draft = { vm.uiState.value.draft }
        main.dispatcher.scheduler.runCurrent()
        assertEquals("https://github.com/acme/web-shop", draft().cloneUrl)
        assertEquals("next", draft().branch)
        assertEquals("web-shop", draft().name)
    }

    @Test
    fun `an address typed in letter by letter is tidied once it's left`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Clone)
        val typed = "github.com/acme/web-shop"
        typed.indices.forEach { vm.editCloneUrl(typed.take(it + 1)) }
        t.scheduler.runCurrent()
        assertEquals(typed, vm.uiState.value.draft.cloneUrl)
        vm.leaveCloneUrl()
        t.scheduler.runCurrent()
        assertEquals("https://$typed", vm.uiState.value.draft.cloneUrl)
    }

    @Test
    fun `a folder already there can be added in place of the clone`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Clone)
        vm.editCloneUrl("https://github.com/acme/storefront.git")
        val config = t.store<ProjectConfigStore>()
        config.loadDirs("/Users/demo/Projects")
        t.settle()
        vm.pickCloneParent("/Users/demo/Projects")
        t.scheduler.runCurrent()
        val taken = "/Users/demo/Projects/storefront"
        assertEquals(CloneDestination(taken, taken), vm.uiState.value.draft.cloneDestination)
        vm.addTakenFolder()
        t.scheduler.runCurrent()
        assertEquals(AddProjectMode.Local, vm.uiState.value.mode)
        assertEquals(taken, vm.uiState.value.draft.localRoot)
    }

    @Test
    fun `SSH lists the saved hosts, and one fills the form`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Ssh)
        t.settle()
        val state = vm.uiState.value
        assertTrue(state.sshHostsLoaded)
        assertEquals(listOf("dev-server", "staging"), state.sshHosts.map { it.name })
        assertFalse(state.sshFieldsVisible)
        vm.pickHost("staging")
        t.scheduler.runCurrent()
        val picked = vm.uiState.value
        assertTrue(picked.sshFieldsVisible)
        assertEquals("deploy", picked.draft.user)
        assertEquals("~/.ssh/id_ed25519", picked.draft.identityFile)
        assertEquals("deploy-staging", picked.draft.name)
        vm.create()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertEquals(true, t.demoProject("deploy-staging")?.isRemote)
    }

    @Test
    fun `a pasted ssh command fills in the server, and a refused login keeps the form`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Ssh)
        t.settle()
        vm.pickHost(MANUAL_HOST_PICK)
        vm.editHost("ssh -p 2222 admin@staging")
        t.scheduler.runCurrent()
        val draft = vm.uiState.value.draft
        assertEquals(listOf("staging", "admin", "2222"), listOf(draft.host, draft.user, draft.port))
        assertEquals("ssh -p 2222 admin@staging", draft.hostCameFrom)

        vm.create()
        t.settle()
        val refused = vm.uiState.value
        assertEquals(SshFault.Field.User, refused.sshCheck.fault?.field)
        assertTrue(refused.sshCheck.tellingFault)
        assertFalse(refused.done)
        assertEquals(null, t.demoProject("admin-staging"))

        vm.sshFaultTold()
        t.scheduler.runCurrent()
        assertEquals(SshFault.Field.User, vm.uiState.value.sshCheck.fault?.field)
        vm.editUser("deploy")
        t.scheduler.runCurrent()
        assertEquals(null, vm.uiState.value.sshCheck.fault)
        vm.create()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertNotNull(t.demoProject("deploy-staging"))
    }

    @Test
    fun `a server that refused the login can be added anyway`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Ssh)
        t.settle()
        vm.pickHost("staging")
        vm.editUser("admin")
        t.scheduler.runCurrent()
        vm.create()
        t.settle()
        assertFalse(vm.uiState.value.done)
        vm.addAnyway()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertNotNull(t.demoProject("admin-staging"))
    }

    @Test
    fun `a new server is asked about, and trusting it adds the project`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.selectMode(AddProjectMode.Ssh)
        t.settle()
        vm.editHost("deploy@web-1")
        vm.leaveHost()
        t.scheduler.runCurrent()
        vm.create()
        t.settle()
        assertTrue(vm.uiState.value.sshCheck.question is SshQuestion.Trust)
        vm.trustServer()
        t.settle()
        assertTrue(vm.uiState.value.done)
        assertNotNull(t.demoProject("deploy-web-1"))
    }

    @Test
    fun `a name the Mac already has fails and keeps the sheet open`() = runTest {
        val t = demoSession()
        val vm = form(t)
        vm.pickLocalRoot("/Users/demo/Projects/storefront")
        vm.create()
        t.settle()
        val state = vm.uiState.value
        assertFalse(state.done)
        assertEquals("A project named “storefront” already exists.", state.mutationError)
        vm.dismissMutationError()
        t.scheduler.runCurrent()
        assertEquals(null, vm.uiState.value.mutationError)
    }
}
