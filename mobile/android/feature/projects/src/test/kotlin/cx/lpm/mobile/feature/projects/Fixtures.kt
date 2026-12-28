package cx.lpm.mobile.feature.projects

import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.ClaudeOwnChoice
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.OnlyHere
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.StatusEntry

fun project(
    name: String,
    running: Boolean = false,
    parent: String = "",
    services: List<String> = emptyList(),
    statusEntries: List<StatusEntry> = emptyList(),
    actions: List<Action> = emptyList(),
    remote: Boolean = false
) = Project(
    name = name,
    label = name,
    running = running,
    isRemote = remote,
    parentName = parent,
    worktree = false,
    workStatus = null,
    autoPull = null,
    claude = ClaudeOwnChoice(),
    statusEntries = statusEntries,
    services = if (running) services.map { Service(it, 0) } else emptyList(),
    allServices = services.map { Service(it, 0) },
    profiles = emptyList(),
    activeProfile = "",
    actions = actions,
    zones = emptyList(),
    configError = null
)

fun gitSnapshot(
    onlyHere: OnlyHere? = null,
    files: List<GitFile> = emptyList(),
    hasUpstream: Boolean = true,
    ahead: Int = 0,
    aheadOfDefault: Int? = null,
    isRepo: Boolean = true
) = GitSnapshot(
    isRepo = isRepo,
    branch = "a",
    detached = false,
    hasUpstream = hasUpstream,
    ahead = ahead,
    behind = 0,
    defaultBranch = "main",
    aheadOfDefault = aheadOfDefault,
    onlyHere = onlyHere,
    ghCli = false,
    files = files,
    autoPulled = null
)

fun gitFile(path: String, status: String = "modified", staged: Boolean = false) =
    GitFile(path, status, staged, "")
