package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.ClaudeAccountChoice
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.core.model.trimmingWhitespace
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.put

/** The projects list: lifecycle, duplicates, statuses, folders and new projects. */
sealed interface WireProjects {
    fun projects(): String = frame("projects")

    fun sidebar(): String = frame("sidebar")

    fun start(name: String, profile: String = ""): String = frame("start") {
        put("name", name)
        put("profile", profile)
    }

    fun stop(name: String): String = frame("stop") { put("name", name) }

    fun toggleService(name: String, service: String): String = frame("toggleService") {
        put("name", name)
        put("service", service)
    }

    /**
     * Stop a service's process if it still runs and start it again; also brings back
     * one that ended. Only for a Mac whose `features` has "serviceRestart".
     */
    fun restartService(name: String, service: String): String = frame("restartService") {
        put("name", name)
        put("service", service)
    }

    /** Stop one service whatever its state; never starts one that ended. */
    fun stopService(name: String, service: String): String = frame("stopService") {
        put("name", name)
        put("service", service)
    }

    /**
     * Leave a crashed service down instead of starting it again. Only for one whose
     * info says it is `restarting`.
     */
    fun stopRestarting(name: String, service: String): String = frame("stopRestarting") {
        put("name", name)
        put("service", service)
    }

    fun status(project: String): String = frame("status") { put("project", project) }

    /**
     * Dismiss a finished agent status. Clears every entry on `paneId` holding
     * `value`, exactly like the desktop's tab-click dismiss.
     */
    fun clearStatus(project: String, paneId: String, value: String): String = frame("clearStatus") {
        put("project", project)
        put("paneId", paneId)
        put("value", value)
    }

    /** Only for a Mac whose `features` has "agentArchive". */
    fun archiveStatus(project: String, keys: List<String>): String = frame("archiveStatus") {
        put("project", project)
        putStrings("keys", keys)
    }

    fun markStatusSeen(project: String, keys: List<String>): String = frame("markStatusSeen") {
        put("project", project)
        putStrings("keys", keys)
    }

    fun markStatusUnread(project: String, keys: List<String>): String = frame("markStatusUnread") {
        put("project", project)
        putStrings("keys", keys)
    }

    /** Only for a Mac whose `features` has "finishPaused". */
    fun finishPaused(project: String, keys: List<String>): String = frame("finishPaused") {
        put("project", project)
        putStrings("keys", keys)
    }

    fun duplicate(name: String, options: DuplicateOptions, reqId: String) = frame("duplicate") {
        put("name", name)
        put("reqId", reqId)
        put("count", options.count)
        putStrings("labels", options.labels.take(options.count).map { it.trimmingWhitespace() })
        putStrings("abouts", options.abouts.take(options.count).map { it.trimmingWhitespace() })
        put("excludeUncommitted", options.excludeUncommitted)
        put("reinstallDeps", options.reinstallDeps)
        put("pullLatest", options.pullLatest)
        put("groupName", options.groupName.trimmingWhitespace())
        put("runMode", options.runMode.rawValue)
        when (options.runMode) {
            RunMode.Action -> put("action", options.actionName)
            RunMode.Command -> put("command", options.command.trimmingWhitespace())
            RunMode.None -> Unit
        }
        if (options.runMode != RunMode.None) {
            if (options.promptEach) {
                putStrings(
                    "prompts",
                    options.prompts.take(options.count).map { it.trimmingWhitespace() }
                )
            } else {
                putNonEmpty("prompt", options.prompt.trimmingWhitespace())
            }
        }
    }

    fun duplicateDefaults(): String = frame("duplicateDefaults")

    /** [keepsBranch] only for a worktree whose `onlyHere` names its branch. */
    fun remove(name: String, keepsBranch: Boolean): String = frame("remove") {
        put("name", name)
        if (keepsBranch) put("keepBranch", true)
    }

    /** `copySetupOutput`, `stopCopySetup`, `copyMerge` and `copyMergeInto`. */
    fun copyWork(verb: String, project: String): String = frame(verb) { put("project", project) }

    /** Several copies in one go, to a Mac that names the merged ones. */
    fun remove(names: List<String>): String = frame("remove") {
        putStrings("names", names)
    }

    /** The copies whose pull request has merged; [fresh] is one merged just now. */
    fun mergedCopies(fresh: String? = null): String = frame("mergedCopies") {
        if (fresh != null) put("fresh", fresh)
    }

    /** Rename a project's display label. An empty `name` clears it (falls back to the id). */
    fun renameProject(project: String, name: String): String = frame("renameProject") {
        put("project", project)
        put("name", name)
    }

    /** Set a project's About; empty clears it. */
    fun setProjectAbout(project: String, about: String): String = frame("setProjectAbout") {
        put("project", project)
        put("about", about)
    }

    /**
     * Give every copy of a project its own ports, [step] apart, or put them all back
     * on the original's (null). [project] may be the original or any copy.
     */
    fun setCopyPorts(project: String, step: Int?): String = frame("setCopyPorts") {
        put("project", project)
        put("step", step)
    }

    /** The scripts a project's copies run. [project] may be the original or any copy. */
    fun copyScripts(project: String): String = frame("copyScripts") { put("project", project) }

    /** Save both scripts; an empty one runs nothing, the repo's included. */
    fun setCopyScripts(project: String, setup: String, cleanup: String): String =
        frame("setCopyScripts") {
            put("project", project)
            put("setup", setup)
            put("cleanup", cleanup)
        }

    /** Let the scripts in the repo's .lpm.yml run, as they were shown; "" for one that isn't held. */
    fun allowCopyScripts(project: String, setup: String, cleanup: String): String =
        frame("allowCopyScripts") {
            put("project", project)
            put("setup", setup)
            put("cleanup", cleanup)
        }

    /** A project file's text, for the unchanged lines a diff leaves out. */
    fun readFile(project: String, path: String): String = frame("readFile") {
        put("project", project)
        put("path", path)
    }

    /** Ask for a link's site icon; the Mac fetches it, or reads its cache. */
    fun linkIcon(url: String): String = frame("linkIcon") { put("url", url) }

    /** Set a duplicate's work status; a null `status` clears it. */
    fun setWorkStatus(project: String, status: WorkStatusInput?): String = frame("setWorkStatus") {
        put("project", project)
        put("status", status?.wire ?: JsonNull)
    }

    /** Set a project's own auto pull choice; a null `value` follows the default. */
    fun setAutoPull(project: String, value: Boolean?): String = frame("setAutoPull") {
        put("project", project)
        put("value", value)
    }

    fun claudeAccounts(): String = frame("claudeAccounts")

    /**
     * Set a project's Claude account, first confirming `confirm` as the person's own and
     * letting the organizations' accounts in `allow` take turns, only for a Mac whose
     * `features` has "allowClaudeAccount".
     */
    fun setClaudeAccount(
        project: String,
        choice: ClaudeAccountChoice,
        confirm: List<String>,
        allow: List<String> = emptyList()
    ): String = frame("setClaudeAccount") {
        put("project", project)
        put("choice", choice.wire)
        if (confirm.isNotEmpty()) putStrings("confirm", confirm)
        if (allow.isNotEmpty()) putStrings("allow", allow)
    }

    fun codexAccounts(): String = frame("codexAccounts")

    /** Set a project's Codex account; "" is the main login, null follows its parent. */
    fun setCodexAccount(project: String, account: String?): String = frame("setCodexAccount") {
        put("project", project)
        put("account", account)
    }

    fun sidebarCreateFolder(name: String): String = frame("sidebarCreateFolder") {
        put("name", name)
    }

    /** Two folders can share a name, so the id says which; an older Mac reads only the name. */
    fun sidebarRenameFolder(id: String, name: String, newName: String): String =
        frame("sidebarRenameFolder") {
            put("id", id)
            put("name", name)
            put("newName", newName)
        }

    fun sidebarDeleteFolder(id: String, name: String): String = frame("sidebarDeleteFolder") {
        put("id", id)
        put("name", name)
    }

    /**
     * Move a project into a folder, or out to the top level when `folder` is null.
     * Without an id the folder goes by name and is created if absent.
     */
    fun sidebarMoveProject(project: String, folder: String?, folderId: String? = null): String =
        frame("sidebarMoveProject") {
            put("project", project)
            putNonEmpty("folder", folder)
            putNonEmpty("folderId", folderId)
        }

    /** The desktop's Pin to top (appended after the other pins) and Unpin. */
    fun sidebarPin(project: String, pinned: Boolean): String = frame("sidebarPin") {
        put("project", project)
        put("pinned", pinned)
    }

    /**
     * List the folders under `path` for the Mac folder browser. An empty/`~` path
     * resolves to $HOME on the Mac; else an absolute path.
     */
    fun listDirs(path: String): String = frame("listDirs") { put("path", path) }

    /** Make the folder [name] inside [path]; answers with the new folder's listing. */
    fun makeDir(path: String, name: String): String = frame("makeDir") {
        put("path", path)
        put("name", name)
    }

    fun listSshHosts(): String = frame("listSshHosts")

    /**
     * Try an SSH project's login and folder before `createSshProject`. `trustHost` goes
     * with it once the person trusts a server the Mac has never connected to.
     */
    fun checkSshProject(reqId: String, ssh: JsonObject, trustHost: Boolean): String =
        frame("checkSshProject") {
            put("reqId", reqId)
            put("ssh", ssh)
            put("trustHost", trustHost)
        }

    /** Create a new empty project (or adopt an existing folder) rooted at `root`. */
    fun createProject(name: String, root: String): String = frame("createProject") {
        put("name", name)
        put("root", root)
    }

    /**
     * Create a project backed by an SSH host. `ssh` is the connection map (`host`,
     * `user`, `port`, `key`, `dir`) the form built.
     */
    fun createSshProject(name: String, ssh: JsonObject): String = frame("createSshProject") {
        put("name", name)
        put("ssh", ssh)
    }

    /**
     * Clone a git repo into a new project (slow — the reply arrives asynchronously
     * after the clone finishes on the Mac).
     */
    fun cloneProject(name: String, url: String, branch: String, destParent: String): String =
        frame("cloneProject") {
            put("name", name)
            put("url", url)
            put("branch", branch)
            put("destParent", destParent)
        }
}
