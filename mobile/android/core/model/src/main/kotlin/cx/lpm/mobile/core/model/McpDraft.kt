package cx.lpm.mobile.core.model

import java.util.concurrent.atomic.AtomicLong

// The MCP server form's state: what it shows, how it turns into what `mcpServerSave`
// takes, and what's wrong with it before it's sent. The desktop's mcpDraft.ts, iOS
// McpDraft.swift.

private val nextEntryId = AtomicLong(1)

data class McpEntryDraft(
    val key: String,
    /** Read from the agent's shell environment, [value] naming the variable. */
    val fromShell: Boolean = false,
    /** Typed text, or the variable's name; "" with [hidden] keeps the value there. */
    val value: String,
    /** A value is written in the file and wasn't sent here. */
    val hidden: Boolean = false,
    /** The key the kept value is under in the file. */
    val was: String? = null,
    val id: Long = nextEntryId.getAndIncrement()
) {
    /** Typed into a field that hides it: kept in the file, or named like a secret. */
    val looksSecret: Boolean
        get() = hidden || (SECRET_KEY.containsMatchIn(key) && "\${" !in value)

    companion object {
        private val SECRET_KEY = Regex("key|token|secret|pass|auth", RegexOption.IGNORE_CASE)
        private val SHELL = Regex("^\\$\\{([A-Za-z_][A-Za-z0-9_]*)\\}$")

        fun blank(key: String = "", value: String = "") = McpEntryDraft(key = key, value = value)

        fun of(e: McpFormEntry) = McpEntryDraft(
            key = e.key,
            fromShell = e.fromShell != null,
            value = e.fromShell ?: e.value.orEmpty(),
            hidden = e.hidden,
            was = if (e.hidden) e.key else null
        )

        /** `${NAME}` alone is a shell variable; anything else is the value itself. */
        fun pasted(e: McpPastedEntry): McpEntryDraft {
            val shell = SHELL.find(e.value)
            return McpEntryDraft(
                key = e.key,
                fromShell = shell != null,
                value =
                    shell?.groupValues?.get(1) ?: e.value
            )
        }
    }
}

enum class McpField { Name, Command, Url, Env, Headers, Agents }

/** Why Codex can't take what the form holds. */
sealed interface McpBlock {
    data object Sse : McpBlock

    data object JustForMe : McpBlock

    /** A shell variable under another name than its key [key]. */
    data class Renamed(val key: String) : McpBlock
}

/** What's wrong with the form, in the desktop's words once the UI says it. */
sealed interface McpIssueText {
    data object NoName : McpIssueText

    data object NameChars : McpIssueText

    data class NameTaken(val name: String, val group: McpGroup) : McpIssueText

    data object NoCommand : McpIssueText

    data object NoUrl : McpIssueText

    data class BadKey(val key: String, val header: Boolean) : McpIssueText

    data object Unnamed : McpIssueText

    data class Twice(val key: String) : McpIssueText

    data class NoShellVariable(val key: String) : McpIssueText

    data class NoValue(val key: String) : McpIssueText

    data object NoAgent : McpIssueText

    data class Blocked(val block: McpBlock) : McpIssueText
}

data class McpIssue(val field: McpField, val text: McpIssueText)

data class McpDraft(
    val original: McpServerForm? = null,
    val name: String = "",
    val group: McpGroup,
    val private: Boolean = false,
    val transport: McpTransport = McpTransport.Stdio,
    val command: String = "",
    /** One argument per line. */
    val args: String = "",
    val url: String = "",
    val env: List<McpEntryDraft> = emptyList(),
    val headers: List<McpEntryDraft> = emptyList(),
    val agents: List<McpAgent> = listOf(McpAgent.Claude, McpAgent.Codex)
) {
    val isNew: Boolean get() = original == null

    fun withPasted(p: McpPastedServer): McpDraft = copy(
        name = name.ifEmpty { p.name.orEmpty().replace(NOT_NAME, "-") },
        transport = p.transport,
        command = p.command,
        args = p.args.joinToString("\n"),
        url = p.url,
        env = p.env.map(McpEntryDraft::pasted),
        headers = p.headers.map(McpEntryDraft::pasted),
        agents = if (p.transport ==
            McpTransport.Sse
        ) {
            agents.filter { it != McpAgent.Codex }
        } else {
            agents
        }
    )

    /**
     * A command typed, or pasted: a server's JSON or `mcp add` line fills the whole form,
     * and a command line splits into the command, its arguments and its `KEY=value`
     * variables (iOS `McpServerFormFields.command`).
     */
    fun withCommand(next: String): McpDraft {
        val pasted = McpParse.inserted(command, next)
        if (pasted.length > 1) {
            McpParse.parsePasted(pasted)?.let { return withPasted(it) }
            val line = if (pasted.trimmingWhitespace().any {
                    it.isWhitespace()
                }
            ) {
                McpParse.fromCommandLine(pasted)
            } else {
                null
            }
            if (line != null) {
                val filled = withPasted(
                    McpPastedServer(
                        null,
                        McpTransport.Stdio,
                        line.command,
                        line.args,
                        "",
                        line.env,
                        emptyList(),
                        0
                    )
                )
                return filled.copy(env = env + filled.env)
            }
        }
        return copy(command = next)
    }

    /**
     * What `mcpServerSave` takes: only what the transport uses, and a value kept in the
     * file sent back as null, naming where it was.
     */
    val input: McpServerInput
        get() {
            val stdio = transport == McpTransport.Stdio
            return McpServerInput(
                name = name.trimmingWhitespace(),
                previous = original?.key,
                group = group,
                private = group == McpGroup.Project && private,
                transport = transport,
                command = if (stdio) command.trimmingWhitespace() else "",
                args = if (stdio) argsOf(args) else emptyList(),
                url = if (stdio) "" else url.trimmingWhitespace(),
                env = if (stdio) inputs(env) else emptyList(),
                headers = if (stdio) emptyList() else inputs(headers),
                agents = agents,
                base = original?.base.orEmpty()
            )
        }

    val isDirty: Boolean
        get() {
            val from = original?.let(::of) ?: new(group == McpGroup.Project)
            val plain = { d: McpDraft -> d.input.copy(base = emptyMap(), previous = null) }
            return plain(this) != plain(from.copy(original = original))
        }

    /**
     * The same edit over the server as its files hold it [now], so another save knows what
     * it replaces. Gone from them, it's a new server. A value it kept that isn't written
     * there any more has to be typed again.
     */
    fun rebased(now: McpServerForm?): McpDraft {
        val kept = { list: List<McpEntryDraft>, there: List<McpFormEntry> ->
            list.map { e ->
                if (e.hidden && there.none { it.hidden && it.key == e.was }) {
                    e.copy(hidden = false, was = null)
                } else {
                    e
                }
            }
        }
        return copy(
            original = now,
            env = kept(env, now?.env.orEmpty()),
            headers = kept(headers, now?.headers.orEmpty())
        )
    }

    /** What the list says is wrong with the server being edited. */
    fun problem(list: McpServerList?): McpProblem? = original?.let { form ->
        list?.servers?.firstOrNull { it.key == form.key }?.problem
    }

    /**
     * Some Claude Code accounts don't have it: saving is what adds it to them, so there's
     * something to save with nothing changed.
     */
    fun missingAccounts(list: McpServerList?): Boolean =
        problem(list)?.kind == "accounts" && McpAgent.Claude in agents

    /** Why [agent] can't be picked for what the form holds, else null. */
    fun agentBlock(agent: McpAgent): McpBlock? {
        if (agent != McpAgent.Codex) return null
        if (transport == McpTransport.Sse) return McpBlock.Sse
        if (group == McpGroup.Project && private) return McpBlock.JustForMe
        val renamed = env.firstOrNull {
            it.fromShell && it.value.trimmingWhitespace().isNotEmpty() &&
                it.value.trimmingWhitespace() != it.key.trimmingWhitespace()
        }
        if (transport == McpTransport.Stdio && renamed != null) return McpBlock.Renamed(renamed.key)
        return null
    }

    /** The first thing wrong with the form, in the order the desktop checks. */
    fun issue(list: McpServerList?): McpIssue? {
        val name = name.trimmingWhitespace()
        if (name.isEmpty()) return McpIssue(McpField.Name, McpIssueText.NoName)
        if (name != original?.name &&
            !NAME.matches(name)
        ) {
            return McpIssue(McpField.Name, McpIssueText.NameChars)
        }
        val key = "${group.wire}:$name"
        if (key != original?.key && list?.servers?.any { it.key == key } == true) {
            return McpIssue(McpField.Name, McpIssueText.NameTaken(name, group))
        }
        if (transport == McpTransport.Stdio) {
            if (command.trimmingWhitespace().isEmpty()) {
                return McpIssue(
                    McpField.Command,
                    McpIssueText.NoCommand
                )
            }
            entriesIssue(env, McpField.Env)?.let { return it }
        } else {
            if (!URL.matches(
                    url.trimmingWhitespace()
                )
            ) {
                return McpIssue(McpField.Url, McpIssueText.NoUrl)
            }
            entriesIssue(headers, McpField.Headers)?.let { return it }
        }
        if (agents.isEmpty()) return McpIssue(McpField.Agents, McpIssueText.NoAgent)
        agents.firstNotNullOfOrNull(::agentBlock)?.let {
            return McpIssue(McpField.Agents, McpIssueText.Blocked(it))
        }
        return null
    }

    /**
     * Secret-looking values typed into a file that's usually committed, which the form
     * asks about before saving.
     */
    val committedSecrets: List<String>
        get() {
            if (group != McpGroup.Project || private) return emptyList()
            return (if (transport == McpTransport.Stdio) env else headers)
                .filter { !it.fromShell && it.value.isNotEmpty() && "\${" !in it.value }
                .filter { SECRETISH.containsMatchIn(it.key) || LONG_WORD.matches(it.value) }
                .map { it.key.trimmingWhitespace() }
                .filter { it.isNotEmpty() }
        }

    /** The files a save writes, for the form's footer. */
    val savedIn: List<String>
        get() = agents.map { agent ->
            when {
                group == McpGroup.Global -> if (agent ==
                    McpAgent.Claude
                ) {
                    "~/.claude.json"
                } else {
                    "~/.codex/config.toml"
                }

                agent == McpAgent.Codex -> ".codex/config.toml"

                private -> "~/.claude.json (this folder)"

                else -> ".mcp.json"
            }
        }

    companion object {
        private val NOT_NAME = Regex("[^A-Za-z0-9_-]")
        private val NAME = Regex("^[A-Za-z0-9_-]{1,64}$")
        private val VAR = Regex("^[A-Za-z_][A-Za-z0-9_]*$")
        private val HEADER = Regex("^[A-Za-z0-9!#$%&'*+.^_`|~-]+$")
        private val URL = Regex("^https?://\\S+$")
        private val LONG_WORD = Regex("^\\S{20,}$")
        private val SECRETISH = Regex(
            "key|token|secret|pass|auth|credential|cookie|pat\\b|^pat|sk_",
            RegexOption.IGNORE_CASE
        )

        fun new(hasProject: Boolean) =
            McpDraft(group = if (hasProject) McpGroup.Project else McpGroup.Global)

        fun of(form: McpServerForm) = McpDraft(
            original = form,
            name = form.name,
            group = form.group,
            private = form.private,
            transport = form.transport,
            command = form.command,
            args = form.args.joinToString("\n"),
            url = form.url,
            env = form.env.map(McpEntryDraft::of),
            headers = form.headers.map(McpEntryDraft::of),
            agents = form.agents
        )

        fun argsOf(text: String): List<String> =
            text.split("\n").map { it.trimmingWhitespace() }.filter { it.isNotEmpty() }

        private fun inputs(list: List<McpEntryDraft>): List<McpEntryInput> = list
            .filter {
                it.key.trimmingWhitespace().isNotEmpty() ||
                    it.value.trimmingWhitespace().isNotEmpty()
            }
            .map {
                val kept = it.hidden && it.value.isEmpty()
                McpEntryInput(
                    key = it.key.trimmingWhitespace(),
                    value = if (it.fromShell || kept) null else it.value,
                    fromShell = if (it.fromShell) it.value.trimmingWhitespace() else null,
                    was = if (kept && !it.fromShell) it.was else null
                )
            }

        private fun entriesIssue(list: List<McpEntryDraft>, field: McpField): McpIssue? {
            val seen = mutableSetOf<String>()
            for (e in list) {
                val key = e.key.trimmingWhitespace()
                if (key.isEmpty() && e.value.trimmingWhitespace().isEmpty()) continue
                val valid = if (field == McpField.Env) VAR.matches(key) else HEADER.matches(key)
                if (!valid) {
                    val text = if (key.isEmpty()) {
                        McpIssueText.Unnamed
                    } else {
                        McpIssueText.BadKey(
                            key,
                            field == McpField.Headers
                        )
                    }
                    return McpIssue(field, text)
                }
                if (!seen.add(key.lowercase())) return McpIssue(field, McpIssueText.Twice(key))
                if (e.fromShell && !VAR.matches(e.value.trimmingWhitespace())) {
                    return McpIssue(field, McpIssueText.NoShellVariable(key))
                }
                if (!e.fromShell && !e.hidden &&
                    e.value.isEmpty()
                ) {
                    return McpIssue(field, McpIssueText.NoValue(key))
                }
            }
            return null
        }
    }
}
