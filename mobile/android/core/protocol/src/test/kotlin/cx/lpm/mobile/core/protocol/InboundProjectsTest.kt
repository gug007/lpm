package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AutoPullMode
import cx.lpm.mobile.core.model.CopyScript
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CustomWorkStatus
import cx.lpm.mobile.core.model.DirListing
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.SshCheckAnswer
import cx.lpm.mobile.core.model.SshFault
import cx.lpm.mobile.core.model.SshHostInfo
import cx.lpm.mobile.core.model.SshQuestion
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.model.defaultWorkStatusPalette
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class InboundProjectsTest {
    @Test
    fun projects() {
        val f = decode<Inbound.Projects>(
            """{ "t": "projects", "autoPullMode": "chosen", "videoQuality": "high", "workStatusOrder": ["done", "custom:Ship"],
                 "workStatuses": [{ "label": "Ship", "emoji": "🚢" }, { "label": " " }],
                 "projects": [{ "name": "storefront", "label": "Storefront", "running": true },
                              { "name": "storefront-2", "parentName": "storefront", "worktree": true }] }"""
        )
        assertEquals(listOf("Storefront", "storefront-2"), f.projects.map { it.label })
        assertTrue(f.projects[1].isDuplicate)
        assertEquals(listOf(CustomWorkStatus("Ship", "🚢")), f.workStatuses)
        assertEquals(listOf("done", "custom:Ship"), f.workStatusOrder)
        assertEquals(AutoPullMode.Chosen, f.autoPullMode)
        assertEquals(VideoQuality.HIGH, f.videoQuality)
        assertEquals(3, f.seenAgentsShown)
        assertFalse(f.keepFinishedAgents)
    }

    @Test
    fun keepFinishedAgentsComesWithTheProjects() {
        val f = decode<Inbound.Projects>("""{ "t": "projects", "keepFinishedAgents": true }""")
        assertTrue(f.keepFinishedAgents)
    }

    @Test
    fun seenAgentsShownStaysWithinTheMacsRange() {
        fun shown(value: Int) = decode<Inbound.Projects>(
            """{ "t": "projects", "seenAgentsShown": $value }"""
        ).seenAgentsShown
        assertEquals(5, shown(5))
        assertEquals(1, shown(0))
        assertEquals(10, shown(40))
    }

    @Test
    fun projectsFromAnOlderMacGetTheShippedPalette() {
        val f = decode<Inbound.Projects>("""{ "t": "projects", "projects": [] }""")
        assertEquals(defaultWorkStatusPalette, f.workStatuses)
        assertEquals(AutoPullMode.Off, f.autoPullMode)
        assertNull(f.videoQuality)
        assertTrue(f.workStatusOrder.isEmpty())
        val malformed =
            decode<Inbound.Projects>(
                """{ "t": "projects", "workStatuses": [{ "label": "A" }, 3] }"""
            )
        assertEquals(defaultWorkStatusPalette, malformed.workStatuses)
        val empty = decode<Inbound.Projects>("""{ "t": "projects", "workStatuses": [] }""")
        assertTrue(empty.workStatuses.isEmpty())
    }

    @Test
    fun sidebar() {
        val f = decode<Inbound.Sidebar>(
            """{ "t": "sidebar", "order": ["storefront", "g-1"],
                 "groups": [{ "id": "g-1", "name": "Client Work", "collapsed": true, "members": ["blog"] }] }"""
        )
        assertEquals(listOf("storefront", "g-1"), f.order)
        assertEquals(ProjectFolder("g-1", "Client Work", true, listOf("blog")), f.groups.single())
        assertNull(f.pins)
        val pinned = decode<Inbound.Sidebar>(
            """{ "t": "sidebar", "order": [], "groups": [], "pins": ["api", "gone"] }"""
        )
        assertEquals(listOf("api", "gone"), pinned.pins)
        assertSame(Inbound.SidebarChanged, Inbound.parse("""{ "t": "sidebar-changed" }"""))
    }

    @Test
    fun pushesWithoutPayload() {
        assertSame(Inbound.ProjectsChanged, Inbound.parse("""{ "t": "projects-changed" }"""))
        assertEquals(
            Inbound.StatusChanged("api"),
            Inbound.parse("""{ "t": "status-changed", "project": "api" }""")
        )
    }

    @Test
    fun status() {
        val f = decode<Inbound.Status>(
            """{ "t": "status", "project": "storefront", "status": [{ "key": "claude", "value": "Running",
                 "priority": 1, "timestamp": 1760000000000, "paneID": "storefront-1", "turnStart": 1759999990000 }] }"""
        )
        assertEquals("Running", f.entries.single().value)
        assertEquals(1_759_999_990_000L, f.entries.single().turnStart)
        assertEquals(0L, f.entries.single().endedAt)
        assertEquals(0L, f.entries.single().pausedAt)
        assertTrue(f.entries.single().shells.isEmpty())
        assertTrue(f.seen.isEmpty())
    }

    @Test
    fun statusOfAPausedTurn() {
        val f = decode<Inbound.Status>(
            """{ "t": "status", "project": "storefront", "status": [{ "key": "claude_code_1", "value": "Running",
                 "priority": 1, "timestamp": 1760000000000, "paneID": "storefront-1",
                 "pausedAt": 1760000060000, "shells": ["Run the test suite"] }] }"""
        )
        assertEquals(1_760_000_060_000L, f.entries.single().pausedAt)
        assertEquals(listOf("Run the test suite"), f.entries.single().shells)
    }

    @Test
    fun statusWithSeenAgents() {
        val f = decode<Inbound.Status>(
            """{ "t": "status", "project": "storefront", "status": [],
                 "seen": [{ "key": "codex_1", "value": "Done", "priority": 20, "timestamp": 1760000000000,
                            "paneID": "storefront-1", "endedAt": 1760000000000, "seenAt": 1760000060000 }] }"""
        )
        assertTrue(f.entries.isEmpty())
        assertEquals(1_760_000_060_000L, f.seen.single().seenAt)
    }

    @Test
    fun duplicateFlow() {
        assertEquals(
            Inbound.DuplicateProgress(1, 3, "storefront-2"),
            Inbound.parse(
                """{ "t": "duplicateProgress", "done": 1, "total": 3, "name": "storefront-2" }"""
            )
        )
        assertEquals(
            Inbound.Duplicate("storefront-2", null, "Open lpm to run the task"),
            Inbound.parse(
                """{ "t": "duplicate", "ok": true, "name": "storefront-2", "names": ["storefront-2"],
                     "warning": "Open lpm to run the task" }"""
            )
        )
        assertEquals(
            Inbound.Duplicate("", "Couldn't duplicate the project.", null),
            Inbound.parse("""{ "t": "duplicate", "ok": false }""")
        )
        assertEquals(
            Inbound.Duplicate("", "No space left", null, reqId = "d1", left = 3),
            Inbound.parse(
                """{ "t": "duplicate", "ok": false, "error": "No space left", "reqId": "d1",
                     "left": 3 }"""
            )
        )
    }

    @Test
    fun duplicateDefaultsPullLatestUnlessSaid() {
        assertEquals(
            Inbound.DuplicateDefaults(
                excludeUncommitted = false,
                reinstallDeps = false,
                pullLatest = true
            ),
            Inbound.parse("""{ "t": "duplicateDefaults" }""")
        )
        assertEquals(
            Inbound.DuplicateDefaults(
                excludeUncommitted = true,
                reinstallDeps = true,
                pullLatest = false
            ),
            Inbound.parse(
                """{ "t": "duplicateDefaults", "excludeUncommitted": true, "reinstallDeps": true, "pullLatest": false }"""
            )
        )
    }

    @Test
    fun projectMutationReplies() {
        assertEquals(Inbound.Remove(null), Inbound.parse("""{ "t": "remove", "ok": true }"""))
        assertEquals(
            Inbound.Remove("Couldn't remove the project."),
            Inbound.parse("""{ "t": "remove" }""")
        )
        assertEquals(
            Inbound.RenameProject("api", null),
            Inbound.parse("""{ "t": "renameProject", "project": "api", "ok": true }""")
        )
        assertEquals(
            Inbound.RenameProject("api", "Couldn't rename the project."),
            Inbound.parse("""{ "t": "renameProject", "project": "api" }""")
        )
        assertEquals(
            Inbound.SetWorkStatus("api", "Couldn't set the status."),
            Inbound.parse("""{ "t": "setWorkStatus", "project": "api", "ok": false }""")
        )
        assertEquals(
            Inbound.SetAutoPull("api", null),
            Inbound.parse("""{ "t": "setAutoPull", "project": "api", "ok": true }""")
        )
        assertEquals(
            Inbound.SetAutoPull("api", "Couldn't change auto pull."),
            Inbound.parse("""{ "t": "setAutoPull", "project": "api" }""")
        )
        assertEquals(
            Inbound.SetCopyPorts("web", null),
            Inbound.parse("""{ "t": "setCopyPorts", "project": "web", "ok": true }""")
        )
        assertEquals(
            Inbound.SetCopyPorts("web", "70000 can't be a step between copies' ports"),
            Inbound.parse(
                """{ "t": "setCopyPorts", "project": "web", "ok": false,
                     "error": "70000 can't be a step between copies' ports" }"""
            )
        )
        assertEquals(
            Inbound.SetCopyPorts("web", "Couldn't change the copies' ports."),
            Inbound.parse("""{ "t": "setCopyPorts", "project": "web" }""")
        )
        assertEquals(
            Inbound.CopyScriptsReply(
                "web",
                CopyScripts(
                    CopyScript("npm ci", repo = "npm ci", held = true),
                    CopyScript("make drop")
                ),
                null
            ),
            Inbound.parse(
                """{ "t": "copyScripts", "project": "web", "ok": true, "scripts": {
                     "setup": { "command": "npm ci", "repo": "npm ci", "held": true },
                     "cleanup": { "command": "make drop", "repo": "", "held": false } } }"""
            )
        )
        assertEquals(
            Inbound.CopyScriptsReply("web", null, "Couldn't save the scripts."),
            Inbound.parse("""{ "t": "setCopyScripts", "project": "web" }""")
        )
        assertEquals(
            Inbound.Remove(null, "Cleanup script failed in web-2"),
            Inbound.parse(
                """{ "t": "remove", "ok": true, "warning": "Cleanup script failed in web-2" }"""
            )
        )
        assertEquals(
            Inbound.SetClaudeAccount("api", "Couldn't change the Claude account."),
            Inbound.parse("""{ "t": "setClaudeAccount", "project": "api", "ok": false }""")
        )
        assertEquals(
            Inbound.SetClaudeAccount("api", "Not signed in"),
            Inbound.parse(
                """{ "t": "setClaudeAccount", "project": "api", "ok": false, "error": "Not signed in" }"""
            )
        )
        assertEquals(
            Inbound.SetCodexAccount("api", null),
            Inbound.parse("""{ "t": "setCodexAccount", "project": "api", "ok": true }""")
        )
        assertEquals(
            Inbound.SetCodexAccount("api", "Couldn't change the Codex account."),
            Inbound.parse("""{ "t": "setCodexAccount", "project": "api", "ok": false }""")
        )
    }

    @Test
    fun claudeAccounts() {
        val ok = decode<Inbound.ClaudeAccounts>(
            """{ "t": "claudeAccounts", "ok": true, "accounts": [{ "id": "default", "signedIn": true }],
                 "switching": { "enabled": false, "active": false, "paused": null, "allowed": [], "maxMembers": 3 } }"""
        )
        assertEquals("Main login", ok.accounts!!.accounts.single().label)
        assertNull(ok.accounts.switching.paused)
        assertNull(
            decode<Inbound.ClaudeAccounts>("""{ "t": "claudeAccounts", "accounts": [] }""").accounts
        )
    }

    @Test
    fun codexAccounts() {
        val ok = decode<Inbound.CodexAccounts>(
            """{ "t": "codexAccounts", "ok": true, "accounts": [
                 { "id": "default", "signedIn": true, "email": "you@example.com", "plan": "Plus" },
                 { "id": "a1", "label": "Work", "signedIn": true, "email": "", "sameAs": "default" }] }"""
        ).accounts!!
        assertEquals(listOf("Main login", "Work"), ok.accounts.map { ok.label(it.id) })
        assertEquals("default", ok.accounts[1].sameAs)
        assertNull(
            decode<Inbound.CodexAccounts>("""{ "t": "codexAccounts", "accounts": [] }""").accounts
        )
    }

    @Test
    fun everySidebarMutationReadsTheSameWay() {
        for (t in listOf(
            "sidebarCreateFolder",
            "sidebarRenameFolder",
            "sidebarDeleteFolder",
            "sidebarMoveProject"
        )) {
            val ok = decode<Inbound.SidebarMutation>(
                """{ "t": "$t", "ok": true, "order": ["g-1"], "groups": [{ "id": "g-1", "name": "Client Work" }] }"""
            )
            assertEquals(listOf("g-1"), ok.order)
            assertNull(ok.error)
            val failed = decode<Inbound.SidebarMutation>("""{ "t": "$t", "ok": false }""")
            assertEquals("Couldn't update folders.", failed.error)
        }
    }

    @Test
    fun pinReplyCarriesThePins() {
        val ok = decode<Inbound.SidebarMutation>(
            """{ "t": "sidebarPin", "ok": true, "order": ["api"], "groups": [], "pins": ["api"] }"""
        )
        assertEquals(listOf("api"), ok.pins)
        assertNull(ok.error)
        val failed = decode<Inbound.SidebarMutation>("""{ "t": "sidebarPin", "ok": false }""")
        assertEquals("Couldn't change the pin.", failed.error)
        assertNull(failed.pins)
    }

    @Test
    fun listDirs() {
        assertEquals(
            Inbound.ListDirs(DirListing("/Users/me", "/Users", listOf("code", "notes")), null),
            Inbound.parse(
                """{ "t": "listDirs", "ok": true, "path": "/Users/me", "parent": "/Users", "dirs": ["code", "notes"] }"""
            )
        )
        assertNull(
            decode<Inbound.ListDirs>(
                """{ "t": "listDirs", "ok": true, "path": "/", "parent": null }"""
            ).listing!!.parent
        )
        assertEquals(
            Inbound.ListDirs(null, "No such folder"),
            Inbound.parse("""{ "t": "listDirs", "ok": false, "error": "No such folder" }""")
        )
        assertEquals(
            Inbound.MakeDir(DirListing("/Users/me/shop", "/Users/me", emptyList()), null),
            Inbound.parse(
                """{ "t": "makeDir", "ok": true, "path": "/Users/me/shop", "parent": "/Users/me", "dirs": [] }"""
            )
        )
        assertEquals(
            Inbound.MakeDir(null, "Couldn't create the folder."),
            Inbound.parse("""{ "t": "makeDir", "ok": false }""")
        )
    }

    @Test
    fun listSshHosts() {
        val ok = decode<Inbound.ListSshHosts>(
            """{ "t": "listSshHosts", "ok": true, "hosts": [{ "name": "box", "hostName": "10.0.0.4", "user": "me", "port": 22 }] }"""
        )
        assertEquals(SshHostInfo("box", "10.0.0.4", "me", 22, ""), ok.hosts.single())
        val failed =
            decode<Inbound.ListSshHosts>(
                """{ "t": "listSshHosts", "hosts": [{ "name": "box" }] }"""
            )
        assertTrue(failed.hosts.isEmpty())
        assertEquals("Couldn't list SSH hosts.", failed.error)
    }

    @Test
    fun checkSshProject() {
        fun answer(rest: String) = decode<Inbound.CheckSshProject>(
            """{ "t": "checkSshProject", "reqId": "r1", $rest }"""
        ).also { assertEquals("r1", it.reqId) }.answer
        fun fault(field: SshFault.Field?, words: String) =
            SshCheckAnswer.Fault(SshFault(field, words))

        assertEquals(SshCheckAnswer.Good, answer(""""ok": true"""))
        assertEquals(
            fault(SshFault.Field.Dir, "No folder"),
            answer(""""ok": true, "fault": { "field": "dir", "words": "No folder" }""")
        )
        assertEquals(
            fault(null, "Odd"),
            answer(""""ok": true, "fault": { "field": "", "words": "Odd" }""")
        )
        assertEquals(
            fault(null, "Enter a host"),
            answer(""""ok": false, "error": "Enter a host"""")
        )
        assertEquals(
            SshCheckAnswer.Question(SshQuestion.Trust("ED25519", "SHA256:x")),
            answer(
                """"ok": true, "needs": { "kind": "trustHost", "keyType": "ED25519", "fingerprint": "SHA256:x" }"""
            )
        )
        assertEquals(
            SshCheckAnswer.Question(SshQuestion.Changed(null)),
            answer(""""ok": true, "identity": { "kind": "changed", "command": null }""")
        )
    }

    @Test
    fun newProjectReplies() {
        assertEquals(
            Inbound.CreateProject("blog", null),
            Inbound.parse(
                """{ "t": "createProject", "ok": true, "name": "blog", "existing": false, "services": ["web"] }"""
            )
        )
        assertEquals(
            Inbound.CreateSshProject("", "Couldn't create the project."),
            Inbound.parse("""{ "t": "createSshProject", "ok": false }""")
        )
        assertEquals(
            Inbound.CloneProject("site", "Couldn't clone the repository."),
            Inbound.parse("""{ "t": "cloneProject", "name": "site" }""")
        )
        assertFalse(
            decode<Inbound.CloneProject>(
                """{ "t": "cloneProject", "ok": true, "name": "site" }"""
            ).error !=
                null
        )
    }
}
