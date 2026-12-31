package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AutoPullMode
import cx.lpm.mobile.core.model.ClaudeAccounts
import cx.lpm.mobile.core.model.CodexAccounts
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CustomWorkStatus
import cx.lpm.mobile.core.model.DirListing
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.SshCheckAnswer
import cx.lpm.mobile.core.model.SshHostInfo
import cx.lpm.mobile.core.model.StatusEntry
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.defaultWorkStatusPalette
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.list
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings

internal val projectParsers = parsers {
    put("projects") { o ->
        Inbound.Projects(
            projects = o.list("projects", Project::parse),
            // A Mac too old to send a palette gets the shipped one.
            workStatuses = o.objects("workStatuses")?.mapNotNull(CustomWorkStatus::parse)
                ?: defaultWorkStatusPalette,
            workStatusOrder = o.strings("workStatusOrder").orEmpty(),
            autoPullMode = AutoPullMode.fromWire(o["autoPullMode"]),
            seenAgentsShown = (o.int("seenAgentsShown") ?: 3).coerceIn(1, 10),
            keepFinishedAgents = o.bool("keepFinishedAgents") ?: false,
            videoQuality = VideoQuality.of(o.string("videoQuality"))
        )
    }
    put("sidebar") { o ->
        Inbound.Sidebar(
            order = o.strings("order").orEmpty(),
            groups = o.list("groups", ProjectFolder::parse),
            pins = o.strings("pins")
        )
    }
    put("sidebar-changed") { Inbound.SidebarChanged }
    put("projects-changed") { Inbound.ProjectsChanged }
    put("status") { o ->
        Inbound.Status(
            project = o.str("project"),
            entries = o.list("status", StatusEntry::parse),
            seen = o.list("seen", StatusEntry::parse),
            scheduled = o.strings("scheduledPanes")
        )
    }
    put("status-changed") { o -> Inbound.StatusChanged(project = o.str("project")) }
    put("duplicateProgress") { o ->
        Inbound.DuplicateProgress(
            done = o.int("done") ?: 0,
            total = o.int("total") ?: 0,
            name = o.str("name")
        )
    }
    put("duplicate") { o ->
        Inbound.Duplicate(
            name = o.str("name"),
            error = o.failure("Couldn't duplicate the project."),
            warning = o.string("warning"),
            reqId = o.string("reqId"),
            left = o.int("left")
        )
    }
    put("duplicateDefaults") { o ->
        Inbound.DuplicateDefaults(
            excludeUncommitted = o.bool("excludeUncommitted") ?: false,
            reinstallDeps = o.bool("reinstallDeps") ?: false,
            pullLatest = o.bool("pullLatest") ?: true
        )
    }
    put("remove") { o ->
        Inbound.Remove(
            error = o.failure("Couldn't remove the project."),
            warning = o.string("warning")
        )
    }
    put("renameProject") { o ->
        Inbound.RenameProject(
            project = o.str("project"),
            error = o.failure("Couldn't rename the project.")
        )
    }
    put("setProjectAbout") { o ->
        Inbound.SetProjectAbout(
            project = o.str("project"),
            error = o.failure("Couldn't save the About.")
        )
    }
    put("setCopyPorts") { o ->
        Inbound.SetCopyPorts(
            project = o.str("project"),
            error = o.failure("Couldn't change the copies' ports.")
        )
    }
    for (type in listOf("copyScripts", "setCopyScripts", "allowCopyScripts")) {
        put(type) { o ->
            Inbound.CopyScriptsReply(
                project = o.str("project"),
                scripts = if (o.ok) CopyScripts.parse(o.obj("scripts")) else null,
                error = o.failure("Couldn't save the scripts.")
            )
        }
    }
    put("linkIcon") { o -> Inbound.LinkIcon(url = o.str("url"), icon = o.string("icon")) }
    put("file") { o ->
        val whole = o.bool("ok") == true && o.bool("truncated") != true
        Inbound.File(o.str("project"), o.str("path"), if (whole) o.string("content") else null)
    }
    put("setWorkStatus") { o ->
        Inbound.SetWorkStatus(
            project = o.str("project"),
            error = o.failure("Couldn't set the status.")
        )
    }
    put("setAutoPull") { o ->
        Inbound.SetAutoPull(
            project = o.str("project"),
            error = o.failure("Couldn't change auto pull.")
        )
    }
    put("claudeAccounts") { o ->
        Inbound.ClaudeAccounts(if (o.ok) ClaudeAccounts.parse(o) else null)
    }
    put("setClaudeAccount") { o ->
        Inbound.SetClaudeAccount(
            project = o.str("project"),
            error = o.failure("Couldn't change the Claude account.")
        )
    }
    put("codexAccounts") { o ->
        Inbound.CodexAccounts(if (o.ok) CodexAccounts.parse(o) else null)
    }
    put("setCodexAccount") { o ->
        Inbound.SetCodexAccount(
            project = o.str("project"),
            error = o.failure("Couldn't change the Codex account.")
        )
    }
    for (t in listOf(
        "sidebarCreateFolder",
        "sidebarRenameFolder",
        "sidebarDeleteFolder",
        "sidebarMoveProject",
        "sidebarPin"
    )) {
        val failed = if (t ==
            "sidebarPin"
        ) {
            "Couldn't change the pin."
        } else {
            "Couldn't update folders."
        }
        put(t) { o ->
            Inbound.SidebarMutation(
                order = o.strings("order").orEmpty(),
                groups = o.list("groups", ProjectFolder::parse),
                pins = o.strings("pins"),
                error = o.failure(failed)
            )
        }
    }
    put("listDirs") { o ->
        Inbound.ListDirs(
            listing = if (o.ok) DirListing.parse(o) else null,
            error = o.failure("Couldn't list folders.")
        )
    }
    put("makeDir") { o ->
        Inbound.MakeDir(
            listing = if (o.ok) DirListing.parse(o) else null,
            error = o.failure("Couldn't create the folder.")
        )
    }
    put("listSshHosts") { o ->
        Inbound.ListSshHosts(
            hosts = if (o.ok) o.list("hosts", SshHostInfo::parse) else emptyList(),
            error = o.failure("Couldn't list SSH hosts.")
        )
    }
    put("checkSshProject") { o ->
        Inbound.CheckSshProject(reqId = o.str("reqId"), answer = SshCheckAnswer.parse(o))
    }
    put("createProject") { o ->
        Inbound.CreateProject(
            name = o.str("name"),
            error = o.failure("Couldn't create the project.")
        )
    }
    put("createSshProject") { o ->
        Inbound.CreateSshProject(
            name = o.str("name"),
            error = o.failure("Couldn't create the project.")
        )
    }
    put("cloneProject") { o ->
        Inbound.CloneProject(
            name = o.str("name"),
            error = o.failure("Couldn't clone the repository.")
        )
    }
}
