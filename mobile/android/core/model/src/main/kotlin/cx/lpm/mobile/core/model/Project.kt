package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

data class Project(
    val name: String,
    val label: String,
    // A few lines on what the project is for, with the links to its ticket or
    // thread; empty when none is set.
    val about: String = "",
    val running: Boolean,
    val isRemote: Boolean,
    /**
     * The server an SSH project runs on, as its config names it; null for any other
     * project, and from an older Mac.
     */
    val sshHost: String? = null,
    /** Only part of a project yet: a synced copy whose first sync isn't through. */
    val unfinishedSync: UnfinishedSync? = null,
    /** On a copy that is still being set up on the Mac; null once it's through. */
    val setup: CopySetup? = null,
    // The project this is a duplicate of; empty for originals. Drives whether the
    // phone offers "Remove" (only duplicates, whose folders are deleted on remove).
    val parentName: String,
    // A duplicate made as a linked git worktree rather than a folder copy.
    val worktree: Boolean,
    // The branch lpm made for a worktree started from an issue; null for any other.
    val worktreeBranch: String? = null,
    // The status a person set on this project, distinct from statusEntries
    // (what the agent is doing). Absent when none is set.
    val workStatus: WorkStatus?,
    // The project's own auto pull choice; null follows its parent or the Mac's
    // setting (see autoPullEnabled).
    val autoPull: Boolean?,
    // How far apart each copy's ports sit, on the original and on every copy of
    // it; null while the copies share the original's ports.
    val copyPorts: Int? = null,
    // On a copy with its own ports: how far its ports moved.
    val portOffset: Int? = null,
    // The project's own Claude account keys; neither set follows its parent or
    // the main accounts.
    val claude: ClaudeOwnChoice,
    // The project's own Codex account: "" is the main login, null follows its parent or
    // the main login.
    val codexAccount: String? = null,
    val statusEntries: List<StatusEntry>,
    // Finished agents already opened, kept until archived. Empty from a Mac
    // without "agentArchive".
    val seenEntries: List<StatusEntry> = emptyList(),
    // The terminals whose agent has something scheduled; empty from an older server.
    val scheduledPanes: List<String> = emptyList(),
    val services: List<Service>,
    val allServices: List<Service>,
    val profiles: List<Profile>,
    val activeProfile: String,
    /** The profile it last started with; empty when none was picked, or from an older Mac. */
    val lastProfile: String = "",
    val actions: List<Action>,
    /** Actions the Mac left out for a config problem, each naming its problem. */
    val actionErrors: List<String> = emptyList(),
    /** Why the repo's .lpm.yml doesn't load; null while it does, or from an older Mac. */
    val repoConfigError: RepoConfigError? = null,
    /** Where its folder was, while it's moved or deleted outside lpm; null while it's there. */
    val folderGone: String? = null,
    val zones: List<Zone>,
    /** Why the Mac couldn't read the project's YAML; the rest of the entry is then empty. */
    val configError: String?
) {
    val id: String get() = name
    val isDuplicate: Boolean get() = parentName.isNotEmpty()

    /** The desktop offers the Status menu on every local project. */
    val canHaveWorkStatus: Boolean get() = !isRemote

    /** Some agent reports here, a seen one included. */
    val hasAgentStatus: Boolean get() = statusEntries.isNotEmpty() || seenEntries.isNotEmpty()

    /** The placeholder, when it's the only service the project has. */
    val placeholderService: Service?
        get() = allServices.singleOrNull()?.takeIf {
            !it.hasSystemCmd && it.configCmd.trim() == PLACEHOLDER_SERVICE_CMD
        }

    /**
     * A copy with fresh status — used by the status-changed push, which must not
     * erase the project's services/actions. A null [scheduled] keeps what is known.
     */
    fun withStatus(
        entries: List<StatusEntry>,
        seen: List<StatusEntry>,
        scheduled: List<String>? = null
    ): Project = copy(
        statusEntries = entries,
        seenEntries = seen,
        scheduledPanes = scheduled ?: scheduledPanes
    )

    /**
     * A copy wearing a status the phone has asked for but the Mac hasn't confirmed
     * yet; the projects push replaces it with what was written.
     */
    fun withWorkStatus(status: WorkStatus?): Project = copy(workStatus = status)

    /** A copy wearing the About the phone just saved, until the projects push. */
    fun withAbout(text: String): Project = copy(about = text)

    fun withAutoPull(value: Boolean?): Project = copy(autoPull = value)

    fun withClaude(own: ClaudeOwnChoice): Project = copy(claude = own)

    fun withCodexAccount(account: String?): Project = copy(codexAccount = account)

    /** A copy wearing the copies' ports the phone just chose, until the projects push. */
    fun withCopyPorts(step: Int?): Project =
        copy(copyPorts = step, portOffset = if (step == null) null else portOffset)

    companion object {
        fun parse(o: JsonObject): Project = Project(
            name = o.string("name").orEmpty(),
            label = o.label(fallback = "name"),
            about = o.string("about").orEmpty().trimmingWhitespace(),
            running = o.bool("running") ?: false,
            isRemote = o.bool("isRemote") ?: false,
            sshHost = o.string("sshHost"),
            unfinishedSync = o.obj("unfinishedSync")?.let(UnfinishedSync::parse),
            setup = o.obj("setup")?.let(CopySetup::parse),
            parentName = o.string("parentName").orEmpty(),
            worktree = o.bool("worktree") ?: false,
            worktreeBranch = o.string("worktreeBranch"),
            workStatus = o.obj("workStatus")?.let(WorkStatus::parse),
            autoPull = o.bool("autoPull"),
            copyPorts = o.int("copyPorts"),
            portOffset = o.int("portOffset"),
            claude = ClaudeOwnChoice.parse(o),
            codexAccount = o.string("codexAccount"),
            statusEntries = o.list("statusEntries", StatusEntry::parse),
            seenEntries = o.list("seenEntries", StatusEntry::parse),
            scheduledPanes = o.strings("scheduledPanes").orEmpty(),
            services = o.list("services", Service::parse),
            allServices = o.list("allServices", Service::parse),
            profiles = o.list("profiles", Profile::parse),
            activeProfile = o.string("activeProfile").orEmpty(),
            lastProfile = o.string("lastProfile").orEmpty(),
            actions = o.list("actions", Action::parse),
            actionErrors = o.strings("actionErrors").orEmpty(),
            repoConfigError = o.obj("repoConfigError")?.let(RepoConfigError::parse),
            folderGone = o.string("folderGone")?.ifEmpty { null },
            zones = o.list("zones", Zone::parse),
            configError = o.string("configError")?.ifEmpty { null }
        )
    }
}

/**
 * What adding a folder on the Mac writes when nothing in it says what to run
 * (projects_crud.rs `dev_services`).
 */
const val PLACEHOLDER_SERVICE_CMD = "echo 'configure me'"

private val SYSTEM_CMDS = listOf("cmdMacos", "cmdLinux", "cmdWindows")

/**
 * A service, on the [port] this project runs it on. [configPort] is the port as the
 * config writes it, on a copy whose ports moved; [configCmd] the command as written,
 * and [hasSystemCmd] that one system or another runs its own in its place.
 * A started service whose command ended is [exited]; [exitCode] is null when the
 * shell couldn't say. [restart] is whether it's set to start again when it crashes,
 * null from a Mac that can't do that; [restarting] that the Mac is about to, and
 * [gaveUpAfter] how many times it did before leaving the service crashed.
 */
data class Service(
    val name: String,
    val port: Int,
    val exited: Boolean = false,
    val exitCode: Int? = null,
    val configPort: Int? = null,
    val configCmd: String = "",
    val hasSystemCmd: Boolean = false,
    /** This computer runs such a command of its own. */
    val runsSystemCmd: Boolean = false,
    val restart: Boolean? = null,
    val restarting: ServiceRestarting? = null,
    val gaveUpAfter: Int? = null
) {
    val id: String get() = name

    companion object {
        fun parse(o: JsonObject): Service = Service(
            name = o.string("name").orEmpty(),
            port = o.int("port") ?: 0,
            configPort = o.int("configPort"),
            configCmd = o.string("configCmd") ?: o.string("cmd").orEmpty(),
            hasSystemCmd = SYSTEM_CMDS.any { o.string(it) != null },
            runsSystemCmd = o.string("configCmd") != null,
            exited = o.bool("exited") ?: false,
            exitCode = o.int("exitCode"),
            restart = o.bool("restart"),
            restarting = (o["restarting"] as? JsonObject)?.let(ServiceRestarting::parse),
            gaveUpAfter = o.int("gaveUpAfter")
        )
    }
}

/**
 * A named bundle of services (mirrors the desktop ProfileInfo). Starting a profile
 * runs exactly its listed services.
 */
data class Profile(val name: String, val services: List<String>) {
    val id: String get() = name

    companion object {
        fun parse(o: JsonObject): Profile = Profile(
            name = o.string("name").orEmpty(),
            services = o.strings("services").orEmpty()
        )
    }
}

/** A sidebar folder (groups.json). `members` are project names contained in it. */
data class ProjectFolder(
    val id: String,
    val name: String,
    val collapsed: Boolean,
    val members: List<String>
) {
    companion object {
        fun parse(o: JsonObject): ProjectFolder = ProjectFolder(
            id = o.string("id").orEmpty(),
            name = o.string("name") ?: "Folder",
            collapsed = o.bool("collapsed") ?: false,
            members = o.strings("members").orEmpty()
        )
    }
}

/**
 * One service in the logs viewer. `paneIndex` is the index to pass to
 * `serviceLogs` when the project is running (null when stopped). One that [exited]
 * while the project runs keeps its pane, and so its logs.
 */
data class ServiceInfo(
    val name: String,
    val paneIndex: Int?,
    val running: Boolean,
    val cmd: String,
    val port: Int,
    val exited: Boolean = false,
    val exitCode: Int? = null
) {
    val id: String get() = name

    companion object {
        fun parse(o: JsonObject): ServiceInfo = ServiceInfo(
            name = o.string("name").orEmpty(),
            paneIndex = o.int("paneIndex"),
            running = o.bool("running") ?: false,
            cmd = o.string("cmd").orEmpty(),
            port = o.int("port") ?: 0,
            exited = o.bool("exited") ?: false,
            exitCode = o.int("exitCode")
        )
    }
}

/**
 * One level of the Mac folder browser (mirrors the Rust `DirListing`): the folder
 * listed, its parent (null at the filesystem root), and the immediate subfolders.
 */
data class DirListing(val path: String, val parent: String?, val dirs: List<String>) {
    companion object {
        fun parse(o: JsonObject): DirListing = DirListing(
            path = o.string("path").orEmpty(),
            parent = o.string("parent"),
            dirs = o.strings("dirs").orEmpty()
        )
    }
}

/**
 * One `~/.ssh/config` host (mirrors the Rust `SshConfigHost`). `port` is 0 and the
 * string fields empty when the host omits them.
 */
data class SshHostInfo(
    val name: String,
    val hostName: String,
    val user: String,
    val port: Int,
    val identityFile: String
) {
    val id: String get() = name

    companion object {
        fun parse(o: JsonObject): SshHostInfo = SshHostInfo(
            name = o.string("name").orEmpty(),
            hostName = o.string("hostName").orEmpty(),
            user = o.string("user").orEmpty(),
            port = o.int("port") ?: 0,
            identityFile = o.string("identityFile").orEmpty()
        )
    }
}
