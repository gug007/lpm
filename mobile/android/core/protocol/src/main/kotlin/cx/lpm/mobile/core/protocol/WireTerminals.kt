package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.AgentLaunch
import cx.lpm.mobile.core.model.SessionAccount
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.put

/** Terminals, actions, background runs, uploads and file previews. */
sealed interface WireTerminals {
    fun terminals(project: String): String = frame("terminals") { put("project", project) }

    /**
     * Subscribe to a terminal's output. `from` is the byte-stream offset this phone
     * already applied: the Mac then replies with just the slice missed since
     * (keeping the screen as-is) instead of a full screen replay. `chat`: the screen
     * shows the terminal as a chat, which leaves control where it is.
     */
    fun sub(id: String, from: Long? = null, chat: Boolean = false): String = frame("sub") {
        put("id", id)
        if (from != null) put("from", from)
        if (chat) put("chat", true)
    }

    fun unsub(id: String): String = frame("unsub") { put("id", id) }

    /** Take control of a terminal shown live elsewhere (the "Take control" button). */
    fun claim(id: String): String = frame("claim") { put("id", id) }

    /** The screen switched to its chat: stop presenting the terminal, keep its stream. */
    fun release(id: String): String = frame("release") { put("id", id) }

    fun input(id: String, data: String): String = frame("in") {
        put("id", id)
        put("d", data)
    }

    /**
     * The Enter that sends a message typed for an agent. This phone's screen can lag, so
     * the Mac leaves out one that would answer a question, or that comes [again] for
     * nothing. An older Mac just presses it.
     */
    fun enter(id: String, again: Boolean): String = frame("in") {
        put("id", id)
        put("d", "\r")
        put("again", again)
    }

    fun resize(id: String, cols: Int, rows: Int): String = frame("resize") {
        put("id", id)
        put("cols", cols)
        put("rows", rows)
    }

    /**
     * A launch with an agent only for a Mac whose `features` has "agentLaunch"; without
     * one it's the plain shell every Mac opens, with [typed] at its prompt for one that
     * has "terminalTyped", or installing the agent named by [install], which the Mac said it
     * doesn't have.
     */
    fun newTerminal(
        project: String,
        launch: AgentLaunch = AgentLaunch(),
        typed: String = "",
        install: String = ""
    ): String = frame("newTerminal") {
        put("project", project)
        if (launch.agent.isEmpty()) putNonEmpty("install", install)
        if (launch.agent.isEmpty()) putNonEmpty("typed", typed)
        if (launch.agent.isNotEmpty()) {
            put("agent", launch.agent)
            putNonEmpty("model", launch.model)
            putNonEmpty("effort", launch.effort)
            putNonEmpty("mode", launch.mode)
            putNonEmpty("prompt", launch.prompt)
            putNonEmpty("account", launch.account)
        }
    }

    fun agentOptions(): String = frame("agentOptions")

    fun agentSessions(project: String, search: String, limit: Int): String =
        frame("agentSessions") {
            put("project", project)
            put("search", search)
            put("limit", limit)
        }

    fun chatSearch(project: String, query: String): String = frame("chatSearch") {
        put("project", project)
        put("query", query)
    }

    fun resumeSession(project: String, provider: String, sessionId: String, title: String): String =
        frame("resumeSession") {
            put("project", project)
            put("provider", provider)
            put("sessionId", sessionId)
            put("title", title)
        }

    fun listDir(project: String, dir: String): String = frame("listDir") {
        put("project", project)
        put("dir", dir)
    }

    fun locatePath(project: String, path: String): String = frame("locatePath") {
        put("project", project)
        put("path", path)
    }

    /**
     * `whenDone` lets the agents it would end finish first, only when `features` has
     * "closeWhenDone"; the same for the other tabs below.
     */
    fun closeTerminal(project: String, id: String, whenDone: Boolean = false): String =
        frame("closeTerminal") {
            put("project", project)
            put("id", id)
            if (whenDone) put("whenDone", true)
        }

    /** Takes back a close that waits; only when `features` has "closeWhenDone". */
    fun keepTerminal(project: String, id: String): String = frame("keepTerminal") {
        put("project", project)
        put("id", id)
    }

    /**
     * Brings lpm forward on the Mac with the tab selected. Only for a Mac whose
     * `features` has "revealTab".
     */
    fun revealTerminal(project: String, id: String): String = frame("revealTerminal") {
        put("project", project)
        put("id", id)
    }

    fun renameTerminal(project: String, id: String, label: String): String =
        frame("renameTerminal") {
            put("project", project)
            put("id", id)
            put("label", label)
        }

    fun pinTerminal(project: String, id: String): String = frame("pinTerminal") {
        put("project", project)
        put("id", id)
    }

    /** Runs an ended terminal again in its tab. Only for a Mac whose `features` has "restartTerminal". */
    fun restartTerminal(project: String, id: String): String = frame("restartTerminal") {
        put("project", project)
        put("id", id)
    }

    /**
     * Restarts the agent running in a tab: it's stopped once its turn is over and its chat
     * goes on in the tab. Only for a Mac whose `features` has "restartAgent".
     */
    fun restartAgent(project: String, id: String): String = frame("restartTerminal") {
        put("project", project)
        put("id", id)
        put("running", true)
    }

    /**
     * The tab menu's fork / title / close-others. Only for a Mac whose `features` has
     * "tabMenu". With [at], a Claude conversation's entry: the fork ends with its turn.
     */
    fun forkTerminal(project: String, id: String, at: String? = null): String =
        frame("forkTerminal") {
            put("project", project)
            put("id", id)
            if (at != null) put("at", at)
        }

    /** A tab to another project on the Mac, only when `features` has "moveTab". */
    fun moveTerminal(project: String, id: String, to: String): String = frame("moveTerminal") {
        put("project", project)
        put("id", id)
        put("to", to)
    }

    fun forkTerminalCopy(project: String, id: String, at: String? = null): String =
        frame("forkTerminalCopy") {
            put("project", project)
            put("id", id)
            if (at != null) put("at", at)
        }

    /**
     * A tab's conversation continued by another agent, through session memory; only
     * when `features` has "continueInAgent".
     */
    fun continueInAgent(project: String, id: String, agent: String): String =
        frame("continueInAgent") {
            put("project", project)
            put("id", id)
            put("agent", agent)
        }

    fun titleTerminal(project: String, id: String): String = frame("titleTerminal") {
        put("project", project)
        put("id", id)
    }

    fun closeOtherTerminals(project: String, id: String, whenDone: Boolean = false): String =
        frame("closeOtherTerminals") {
            put("project", project)
            put("id", id)
            if (whenDone) put("whenDone", true)
        }

    /** Continue a Claude tab's conversation on another account; only when `features` has "tabAccount". */
    fun switchTerminalAccount(project: String, id: String, account: String): String =
        frame("switchTerminalAccount") {
            put("project", project)
            put("id", id)
            put("account", account)
        }

    /** Put away a Claude tab's limit bar, on the Mac and every phone; only for a terminal listed with `limitStop`. */
    fun dismissLimitStop(project: String, id: String): String = frame("dismissLimitStop") {
        put("project", project)
        put("id", id)
    }

    /**
     * Carry a stopped Claude tab on with its `limitStop.switchTo`; only when `features`
     * has "limitWays".
     */
    fun continueWithModel(project: String, id: String): String = frame("continueWithModel") {
        put("project", project)
        put("id", id)
    }

    /**
     * Carry it on once its limit resets; only when `features` has "limitWays". [all]: in
     * every tab the same limit stopped, too.
     */
    fun continueAtReset(project: String, id: String, all: Boolean = false): String =
        frame("continueAtReset") {
            put("project", project)
            put("id", id)
            if (all) put("all", true)
        }

    fun reorderTerminals(project: String, order: List<String>): String = frame("reorderTerminals") {
        put("project", project)
        putStrings("order", order)
    }

    /**
     * [prompt] only for a Mac with "actionPrompt": the first prompt for the agent the action
     * opens. [account] only for one with "launchAccount": what that agent starts on.
     */
    fun runAction(
        project: String,
        action: String,
        inputValues: Map<String, String> = emptyMap(),
        confirmed: Boolean = false,
        prompt: String = "",
        account: SessionAccount? = null
    ): String = frame("runAction") {
        put("project", project)
        put("action", action)
        putStringMap("inputValues", inputValues)
        put("confirmed", confirmed)
        putNonEmpty("prompt", prompt)
        if (account != null) {
            put("agent", account.tool)
            put("account", account.id)
        }
    }

    fun runActionBackground(
        project: String,
        action: String,
        inputValues: Map<String, String>,
        runId: String
    ): String = frame("runActionBackground") {
        put("project", project)
        put("action", action)
        putStringMap("inputValues", inputValues)
        put("runId", runId)
    }

    /**
     * An action's popup page and data. [fresh] runs its commands again. Only for a Mac
     * whose `features` has "actionPopup".
     */
    fun actionPopup(project: String, action: String, fresh: Boolean): String =
        frame("actionPopup") {
            put("project", project)
            put("action", action)
            if (fresh) put("fresh", true)
        }

    /**
     * An action's app page and data, made like a popup's. Only for a Mac whose
     * `features` has "actionApp".
     */
    fun actionApp(project: String, action: String, fresh: Boolean): String = frame("actionApp") {
        put("project", project)
        put("action", action)
        if (fresh) put("fresh", true)
    }

    fun actionBgOutput(project: String, runId: String): String = frame("actionBgOutput") {
        put("project", project)
        put("runId", runId)
    }

    fun cancelActionBackground(runId: String): String = frame("cancelActionBackground") {
        put("runId", runId)
    }

    fun backgroundRuns(project: String): String = frame("backgroundRuns") {
        put("project", project)
    }

    /**
     * An upload carrying a per-upload `reqId` the server echoes back, so the phone
     * matches each reply to its chip independent of order. `name` saves the blob
     * under its original basename (files).
     */
    fun upload(id: String, data: String, mime: String, name: String?, reqId: String): String =
        frame("upload") {
            put("id", id)
            put("data", data)
            put("mime", mime)
            put("reqId", reqId)
            putNonEmpty("name", name)
        }

    /**
     * A take the Mac transcribes, for one whose `features` has "dictation". `pcm` is
     * base64 of 16-bit little-endian mono samples at 16 kHz. [hint] is "talk" on a take
     * for the Talk sheet, and left out anywhere else.
     */
    fun dictateStart(id: String, hint: String? = null): String = frame("dictateStart") {
        put("id", id)
        putNonEmpty("hint", hint)
    }

    fun dictateAudio(id: String, pcm: String): String = frame("dictateAudio") {
        put("id", id)
        put("pcm", pcm)
    }

    fun dictateStop(id: String): String = frame("dictateStop") { put("id", id) }

    fun dictateCancel(id: String): String = frame("dictateCancel") { put("id", id) }

    /**
     * The chunked attach, for a Mac whose `features` has "fileUpload": begin with the
     * name and size, send each piece at its offset after the last one is
     * acknowledged, then `uploadDone` answers with the path to paste.
     */
    fun uploadBegin(id: String, name: String, bytes: Long, reqId: String): String =
        frame("uploadBegin") {
            put("id", id)
            put("name", name)
            put("bytes", bytes)
            put("reqId", reqId)
        }

    fun uploadChunk(
        id: String,
        uploadId: String,
        offset: Long,
        data: String,
        reqId: String
    ): String = frame("uploadChunk") {
        put("id", id)
        put("uploadId", uploadId)
        put("offset", offset)
        put("b64", data)
        put("reqId", reqId)
    }

    fun uploadDone(id: String, uploadId: String, reqId: String): String = frame("uploadDone") {
        put("id", id)
        put("uploadId", uploadId)
        put("reqId", reqId)
    }

    /** No `reqId`: the Mac answers an abort with nothing. */
    fun uploadAbort(id: String, uploadId: String): String = frame("uploadAbort") {
        put("id", id)
        put("uploadId", uploadId)
    }

    /**
     * One byte range of any file for the preview sheet. A relative `path` resolves
     * against `project`'s root, or with [page] (an action page's `files`) against
     * that page's folder; with [git], one version of a changed picture
     * (`ChangedPicture.wire`). `reqId` routes the reply to its fetch.
     */
    fun fileChunk(
        reqId: String,
        project: String,
        path: String,
        offset: Long,
        length: Long,
        page: String? = null,
        git: JsonObject? = null
    ): String = frame("fileChunk") {
        put("reqId", reqId)
        put("project", project)
        put("path", path)
        put("offset", offset)
        put("length", length)
        page?.let { put("page", it) }
        git?.let { put("git", it) }
    }
}
