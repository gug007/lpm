package cx.lpm.mobile.feature.config.add

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The desktop's sshTarget.test.ts and sshHostLine.test.ts, on the phone's port. */
class SshHostLineTest {
    @Test
    fun `it takes a command, a login and a port apart`() {
        val web = SshHostLine("web-1", "deploy", 2222)
        assertEquals(web, readSshHostLine("ssh -p 2222 deploy@web-1"))
        assertEquals(web, readSshHostLine(" deploy@web-1:2222\n"))
        assertEquals(web.copy(user = ""), readSshHostLine("web-1:2222"))
        assertEquals(
            web.copy(port = 0, key = "~/.ssh/key"),
            readSshHostLine("ssh -i ~/.ssh/key deploy@web-1")
        )
        assertEquals(web.copy(user = "root"), readSshHostLine("ssh -l root -p2222 web-1"))
        assertEquals(SshHostLine("staging"), readSshHostLine("ssh staging"))
        val v6 = SshHostLine("fd7a:115c:a1e0::1", "root")
        assertEquals(v6.copy(port = 2222), readSshHostLine("root@[fd7a:115c:a1e0::1]:2222"))
        assertEquals(v6, readSshHostLine("root@fd7a:115c:a1e0::1"))
    }

    @Test
    fun `a host or an alias stays as typed`() {
        val hosts =
            listOf("web-1", "10.0.0.5", "staging.example.com", "fd7a:115c:a1e0::1", "::1", "")
        for (host in hosts) {
            assertNull(host, readSshHostLine(host))
            assertNull(host, sshHostProblem(host))
        }
    }

    @Test
    fun `it says what it can't keep instead of cutting it`() {
        assertEquals(SshHostProblem.Option("-J"), sshHostProblem("ssh -J jump deploy@web-1"))
        assertEquals(SshHostProblem.Option("-o"), sshHostProblem("ssh -oProxyJump=jump web-1"))
        val unreadable = listOf(
            "ssh://deploy@web-1",
            "ssh web-1 ls",
            "deploy@web-1:/srv",
            "ssh -p x web-1",
            "root@h:0",
            "root@h:70000",
            "@host",
            "ssh -p"
        )
        for (line in unreadable) {
            assertNull(line, readSshHostLine(line))
            assertEquals(line, SshHostProblem.Unreadable, sshHostProblem(line))
        }
    }

    @Test
    fun `only what the line names replaces the other fields`() {
        val settled = AddProjectDraft(
            host = "ssh  -p 2222 web-1",
            user = "root",
            identityFile = "~/.ssh/mine"
        ).settlingHost()
        assertEquals(listOf("web-1", "root", "2222"), with(settled) { listOf(host, user, port) })
        assertEquals("~/.ssh/mine", settled.identityFile)
        assertEquals("ssh -p 2222 web-1", settled.hostCameFrom)
        assertNull(settled.copy(host = "web-2").hostCameFrom)
    }
}
