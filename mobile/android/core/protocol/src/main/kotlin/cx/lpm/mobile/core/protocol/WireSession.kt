package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.WakeTarget
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject

/** Pairing, sign-in, presence, push registration, the Mac's machines and updating lpm. */
sealed interface WireSession {
    /**
     * `replaces` names a device record on the Mac this pairing should retire — a
     * re-pair after the Mac lost this phone's credential. Omitted when absent, so
     * older Macs (which ignore unknown keys) behave exactly as before.
     *
     * Every first frame carries `phoneId`, this install's own id, so a Mac can refuse
     * a phone it removed whichever credential or Mac it comes through.
     */
    fun pair(code: String, name: String, phoneId: String, replaces: String? = null): String =
        frame("pair") {
            put("code", code)
            put("name", name)
            put("phoneId", phoneId)
            putNonEmpty("replaces", replaces)
        }

    /**
     * Request approve-on-Mac pairing: no code, the Mac shows an Allow dialog with a
     * match code the phone also displays. Sent as the first frame in that mode.
     */
    fun pairRequest(name: String, phoneId: String, replaces: String? = null): String =
        frame("pairRequest") {
            put("name", name)
            put("phoneId", phoneId)
            putNonEmpty("replaces", replaces)
        }

    /** `away` for an app that isn't on screen, so the Mac keeps sending it alerts. */
    fun auth(deviceId: String, token: String, phoneId: String, away: Boolean = false): String =
        frame("auth") {
            put("deviceId", deviceId)
            put("token", token)
            put("phoneId", phoneId)
            if (away) put("active", false)
        }

    /**
     * Sign in to the Mac and ask it to carry this connection to one of the machines
     * it connects to; the machine then answers as itself.
     */
    fun relay(deviceId: String, token: String, slug: String, phoneId: String): String =
        frame("relay") {
            put("deviceId", deviceId)
            put("token", token)
            put("slug", slug)
            put("phoneId", phoneId)
        }

    /** Ask the Mac to forget this phone: the user removed it here. */
    fun unpair(deviceId: String, token: String, phoneId: String): String = frame("unpair") {
        put("deviceId", deviceId)
        put("token", token)
        put("phoneId", phoneId)
    }

    fun ping(): String = frame("ping")

    /** `hold`: the Mac may keep output back while this phone is away. */
    fun presence(active: Boolean): String = frame("presence") {
        put("active", active)
        put("hold", true)
    }

    /**
     * Register (or refresh) this device's push identity. `key` is the base64
     * AES-256 push key shared with the notification decrypter.
     */
    fun apnsToken(
        token: String,
        env: String,
        key: String,
        notifyWaiting: Boolean,
        notifyDone: Boolean,
        notifyError: Boolean,
        notifyAutomationStarted: Boolean,
        notifyAutomationDone: Boolean,
        notifyAutomationError: Boolean,
        notifyWeeklyRecap: Boolean,
        notifyCi: Boolean,
        notifyDisk: Boolean,
        notifyProjects: Map<String, String> = emptyMap()
    ): String = frame("apnsToken") {
        put("token", token)
        put("env", env)
        put("key", key)
        putNotify(
            notifyWaiting,
            notifyDone,
            notifyError,
            notifyAutomationStarted,
            notifyAutomationDone,
            notifyAutomationError,
            notifyWeeklyRecap,
            notifyCi,
            notifyDisk,
            notifyProjects
        )
    }

    // The kinds of alert the phone wants, the same for both registrations.
    private fun JsonObjectBuilder.putNotify(
        waiting: Boolean,
        done: Boolean,
        error: Boolean,
        automationStarted: Boolean,
        automationDone: Boolean,
        automationError: Boolean,
        weeklyRecap: Boolean,
        ci: Boolean,
        disk: Boolean,
        projects: Map<String, String>
    ) = putJsonObject("notify") {
        put("waiting", waiting)
        put("done", done)
        put("error", error)
        put("automationStarted", automationStarted)
        put("automationDone", automationDone)
        put("automationError", automationError)
        put("weeklyRecap", weeklyRecap)
        put("ci", ci)
        put("disk", disk)
        // This app shows `lpm generate` and `lpm signin` requests, and people asking to
        // join a shared tab; the Mac sends them only with `waiting` on.
        put("generate", true)
        put("signin", true)
        put("share", true)
        putProjects(projects)
    }

    // Only the projects heard less about; the rest hear everything.

    /**
     * The report an answer is for, or, for a read no report stands for, the question
     * asked before the agent starts.
     */
    private fun JsonObjectBuilder.putReport(read: AgentDialogRead) {
        if (read.key.isEmpty()) {
            put("start", true)
        } else {
            put("key", read.key)
            put("ts", read.ts)
        }
    }

    private fun JsonObjectBuilder.putProjects(levels: Map<String, String>) {
        if (levels.isEmpty()) return
        putJsonObject("projects") { levels.forEach { (project, level) -> put(project, level) } }
    }

    /**
     * The platform-neutral registration ("fcm" here; iOS keeps [apnsToken]). `env`
     * is APNs-only, so it's left out when null.
     */
    fun pushToken(
        platform: String,
        token: String,
        env: String?,
        key: String,
        notifyWaiting: Boolean,
        notifyDone: Boolean,
        notifyError: Boolean,
        notifyAutomationStarted: Boolean,
        notifyAutomationDone: Boolean,
        notifyAutomationError: Boolean,
        notifyWeeklyRecap: Boolean,
        notifyCi: Boolean,
        notifyDisk: Boolean,
        notifyProjects: Map<String, String> = emptyMap()
    ): String = frame("pushToken") {
        put("platform", platform)
        put("token", token)
        env?.let { put("env", it) }
        put("key", key)
        putNotify(
            notifyWaiting,
            notifyDone,
            notifyError,
            notifyAutomationStarted,
            notifyAutomationDone,
            notifyAutomationError,
            notifyWeeklyRecap,
            notifyCi,
            notifyDisk,
            notifyProjects
        )
    }

    /**
     * An answer from a notification: `allow`, `deny` or `reply` (with `text`) to the
     * alert's own report, and to the [dialog] it showed: a `deny` names one with no
     * [option]. Only for a Mac whose `features` has "answerAgent".
     */
    fun answerAgent(
        project: String,
        terminalId: String,
        key: String,
        ts: Long,
        action: String,
        text: String?,
        reqId: String,
        dialog: String? = null,
        option: String? = null
    ): String = frame("answerAgent") {
        put("project", project)
        put("terminalId", terminalId)
        put("key", key)
        put("ts", ts)
        put("action", action)
        text?.let { put("text", it) }
        if (dialog != null) {
            put("dialog", dialog)
            option?.let { put("option", it) }
        }
        put("reqId", reqId)
    }

    /**
     * The dialog a waiting agent's terminal shows. Only for a Mac whose `features` has
     * "agentDialog"; with [start], also what it shows while nothing waits there, the
     * question an agent asks before it starts ("agentDialogStart").
     */
    fun agentDialog(project: String, terminalId: String, start: Boolean = false): String =
        frame("agentDialog") {
            put("project", project)
            put("terminalId", terminalId)
            put("aside", true)
            if (start) put("start", true)
        }

    /**
     * Have Claude Code go back to before [prompt] (the conversation's [item]), passing
     * [skip] later prompts that read the same; [code] restores its files too, and with
     * [stop] a turn at work is stopped first instead of refused. Only for a Mac whose
     * `features` has "rewindAgent".
     */
    fun rewindAgent(
        project: String,
        terminalId: String,
        item: String,
        prompt: String,
        skip: Int,
        code: Boolean,
        reqId: String,
        stop: Boolean = false,
        checkpoint: String? = null,
        paths: List<String> = emptyList(),
        whole: Boolean = false
    ): String = frame("rewindAgent") {
        put("project", project)
        put("terminalId", terminalId)
        put("item", item)
        put("prompt", prompt)
        put("skip", skip)
        put("restore", if (code) "both" else "conversation")
        if (stop) put("stop", true)
        put("reqId", reqId)
        // lpm puts the files back from the turn's checkpoint, every one with [whole], else
        // what the chat changed since; Claude only the conversation.
        if (code && checkpoint != null) {
            put("checkpoint", checkpoint)
            putStrings("paths", paths)
            put("whole", whole)
        }
    }

    /**
     * Stop an agent from its chat; a Claude stopped before it answers [prompt] hands it
     * back, and the reply's `back` says it did. Only for a Mac whose `features` has
     * "stopAgent".
     */
    fun stopAgent(project: String, terminalId: String, prompt: String, reqId: String): String =
        frame("stopAgent") {
            put("project", project)
            put("terminalId", terminalId)
            put("prompt", prompt)
            put("reqId", reqId)
        }

    /**
     * Switch a tab's Claude Code to a permission [mode]. Only for a Mac whose `features`
     * has "agentMode".
     */
    fun setAgentMode(project: String, terminalId: String, mode: String, reqId: String): String =
        frame("setAgentMode") {
            put("project", project)
            put("terminalId", terminalId)
            put("mode", mode)
            put("reqId", reqId)
        }

    /**
     * What a chat's agent runs on, with the models and levels it can be switched to. Only for
     * a Mac whose `features` has "chatModel", as is the one after it.
     */
    fun chatModel(project: String, terminalId: String, reqId: String): String = frame("chatModel") {
        put("project", project)
        put("terminalId", terminalId)
        put("reqId", reqId)
    }

    /** Switch a chat's agent to a model or a level, the other empty. */
    fun setChatModel(
        project: String,
        terminalId: String,
        model: String,
        effort: String,
        reqId: String
    ): String = frame("setChatModel") {
        put("project", project)
        put("terminalId", terminalId)
        put("model", model)
        put("effort", effort)
        put("reqId", reqId)
    }

    /**
     * Pick one of a dialog's options, naming the report and the dialog it was picked
     * from, so the Mac types it only while both still stand.
     */
    fun pickAgentDialog(read: AgentDialogRead, option: String, reqId: String): String =
        frame("answerAgent") {
            put("project", read.project)
            put("terminalId", read.terminalId)
            putReport(read)
            put("action", "pick")
            put("option", option)
            put("dialog", read.dialog?.id.orEmpty())
            put("reqId", reqId)
        }

    /**
     * Do [form] in the question form [read] shows (a tab, a step, a move, a note,
     * cancel), naming the report and dialog as a pick does. Only for a Mac whose
     * `features` has "agentDialogForm".
     */
    fun actOnAgentDialog(read: AgentDialogRead, form: AgentFormAction, reqId: String): String =
        frame("answerAgent") {
            put("project", read.project)
            put("terminalId", read.terminalId)
            putReport(read)
            put("action", "form")
            put("dialog", read.dialog?.id.orEmpty())
            putJsonObject("form") {
                put("kind", form.kind)
                when (form) {
                    is AgentFormAction.Tab -> put("to", form.to)
                    is AgentFormAction.Step -> put("by", form.by)
                    is AgentFormAction.Move -> put("by", form.by)
                    is AgentFormAction.Note -> put("text", form.text)
                    AgentFormAction.Cancel -> Unit
                }
            }
            put("reqId", reqId)
        }

    /**
     * Do [action] on the MCP server's form [read] shows, the way its keys would, naming the
     * report and dialog as a pick does. Only for a Mac whose `features` has
     * "agentDialogMcpForm".
     */
    fun actOnMcpForm(read: AgentDialogRead, action: McpFormAction, reqId: String): String =
        frame("answerAgent") {
            put("project", read.project)
            put("terminalId", read.terminalId)
            put("key", read.key)
            put("ts", read.ts)
            put("action", "mcpForm")
            put("dialog", read.dialog?.id.orEmpty())
            putJsonObject("mcpForm") {
                put("kind", action.kind)
                when (action) {
                    is McpFormAction.Field -> put("to", action.to)
                    is McpFormAction.Text -> put("text", action.text)
                    is McpFormAction.Choose -> put("to", action.to)
                    is McpFormAction.More -> put("by", action.by)
                    is McpFormAction.Toggle -> put("to", if (action.yes) "Yes" else "No")
                    else -> Unit
                }
            }
            put("reqId", reqId)
        }

    /**
     * Answer with [text] in the text box [option] names, sent with a yes when [approve]
     * (a box that approves). Only for a Mac whose `features` has "agentDialogInput".
     */
    fun writeAgentDialog(
        read: AgentDialogRead,
        option: String,
        text: String,
        approve: Boolean,
        reqId: String
    ): String = frame("answerAgent") {
        put("project", read.project)
        put("terminalId", read.terminalId)
        putReport(read)
        put("action", "input")
        put("option", option)
        put("dialog", read.dialog?.id.orEmpty())
        put("text", text)
        if (approve) put("approve", true)
        put("reqId", reqId)
    }

    /**
     * Live updates on or off for this phone. An FCM phone names no token: the Mac
     * reaches it on its push token. Only for a Mac whose `features` has "liveActivity".
     */
    fun liveActivity(on: Boolean): String = frame("liveActivity") { put("on", on) }

    /** The machines this Mac connects to (its Linux servers and other Macs). */
    fun machines(): String = frame("machines")

    /** Ask the Mac to have one of its machines arm a pairing code for this phone. */
    fun machinePair(slug: String): String = frame("machinePair") { put("slug", slug) }

    /** Take the step a machine's `trouble` offered. No reply; `machines` pushes follow. */
    fun machineStep(slug: String, step: String): String = frame("machineStep") {
        put("slug", slug)
        put("step", step)
    }

    /** [machine]: "all", "local" or a paired computer's slug; none = this Mac alone. */
    fun stats(days: Int, machine: String? = null, fresh: Boolean = false): String = frame("stats") {
        put("days", days)
        if (machine != null) put("machine", machine)
        if (fresh) put("fresh", true)
    }

    /**
     * "last" or "this" [week], or month for [period] "month"; [fresh] reads again instead
     * of the Mac's last ten minutes.
     */
    fun weeklyRecap(week: String, period: String = "week", fresh: Boolean = false): String =
        frame("weeklyRecap") {
            put("week", week)
            if (period != "week") put("period", period)
            if (fresh) put("fresh", true)
        }

    fun limits(): String = frame("limits")

    /** A Usage card's "Read it now", only for a Mac whose `features` has "readUsage". */
    fun readUsage(account: String): String = frame("readUsage") { put("account", account) }

    /** Limit reminders, only for a Mac whose `features` has "limitReminders". */
    fun limitReminders(): String = frame("limitReminders")

    fun setLimitReminder(limit: String, window: String, resetsAt: Long, name: String): String =
        frame("setLimitReminder") {
            put("limit", limit)
            put("window", window)
            put("resetsAt", resetsAt)
            put("name", name)
        }

    fun clearLimitReminder(limit: String, window: String): String = frame("clearLimitReminder") {
        put("limit", limit)
        put("window", window)
    }

    /** `lpm generate` requests, only for a Mac whose `features` has "generateApproval". */
    fun generateRequests(): String = frame("generateRequests")

    fun answerGenerate(id: String, decision: String, prompt: String?, key: String?): String =
        frame("answerGenerate") {
            put("id", id)
            put("decision", decision)
            prompt?.let { put("prompt", it) }
            putNonEmpty("key", key)
        }

    /** `lpm signin` requests, only for a Mac whose `features` has "signinApproval". */
    fun signinRequests(): String = frame("signinRequests")

    /**
     * "deny", "never", "self" or "allow" while a request asks ([always] sets the login to
     * Always, [login] is the account picked here), "password" with a new [password] for a
     * login the site refused, "code" with the [code] the site asks for, "done" or "cancel"
     * while signing in.
     */
    fun answerSignin(
        id: String,
        decision: String,
        always: Boolean = false,
        code: String? = null,
        login: String? = null,
        password: String? = null
    ): String = frame("answerSignin") {
        put("id", id)
        put("decision", decision)
        if (always) put("always", true)
        code?.let { put("code", it) }
        login?.let { put("login", it) }
        password?.let { put("password", it) }
    }

    /**
     * Stop everything: every agent browser closed and signed out, every Always login back
     * on Ask. Only for a Mac whose `features` has "signinStop".
     */
    fun stopSignins(): String = frame("stopSignins")

    /** Asks a machine to wake another one, only when its `features` has "wake". */
    fun wake(targets: List<WakeTarget>, port: Int): String = frame("wake") {
        put("port", port)
        putJsonArray("targets") { targets.forEach { add(it.toJson()) } }
    }

    fun ttsSpeak(reqId: String, text: String): String = frame("ttsSpeak") {
        put("reqId", reqId)
        put("text", text)
    }

    fun updateCheck(force: Boolean = false): String = frame("updateCheck") {
        if (force) put("force", true)
    }

    fun updateInstall(): String = frame("updateInstall")

    fun updateCancel(): String = frame("updateCancel")

    fun updateSchedule(): String = frame("updateSchedule")

    fun updateUnschedule(): String = frame("updateUnschedule")

    fun keepAwake(): String = frame("keepAwake")

    fun keepAwakeSet(mode: String, minutes: Int?): String = frame("keepAwakeSet") {
        put("mode", mode)
        if (minutes != null) put("minutes", minutes)
    }

    fun disk(): String = frame("disk")

    fun diskClean(): String = frame("diskClean")

    fun power(): String = frame("power")

    fun lockScreen(): String = frame("lockScreen")

    fun sleepNow(): String = frame("sleepNow")

    fun sleepWhenIdle(on: Boolean): String = frame("sleepWhenIdle") { put("on", on) }

    fun launchLpm(): String = frame("launchLpm")
}
