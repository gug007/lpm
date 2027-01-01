package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.ConversationKept
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** An agent tab's conversation. Only for a Mac whose `features` has "agentConversation". */
sealed interface WireConversation {
    /** Its newest answers, from a Mac with "agentAnswers". */
    fun answers(id: String, project: String, limit: Int, reqId: String): String = frame("answers") {
        put("id", id)
        put("project", project)
        put("limit", limit)
        put("reqId", reqId)
    }

    /** The last answer of a past session, from a Mac with "sessionAnswers". */
    fun lastAnswer(provider: String, sessionId: String, project: String, reqId: String): String =
        frame("answers") {
            putJsonObject("session") {
                put("provider", provider)
                put("sessionId", sessionId)
            }
            put("project", project)
            put("limit", 1)
            put("reqId", reqId)
        }

    // A subagent's own conversation goes by the call that sent it off, under `agent`,
    // from a Mac with "conversationAgents".
    fun conversationWatch(id: String, project: String, agent: String? = null): String =
        frame("conversationWatch") {
            put("id", id)
            put("project", project)
            agent?.let { put("agent", it) }
        }

    fun conversationUnwatch(id: String, agent: String? = null): String =
        frame("conversationUnwatch") {
            put("id", id)
            agent?.let { put("agent", it) }
        }

    /** What the phone holds from before a watch's list, from a Mac that marks its entries. */
    fun conversationKept(id: String, kept: ConversationKept, agent: String? = null): String =
        frame("conversationKept") {
            put("id", id)
            put("from", kept.from)
            put("before", kept.before)
            putStrings("marks", kept.marks)
            agent?.let { put("agent", it) }
        }

    /** Back from [before] to the entry [until] when it's given, else the few before it. */
    fun conversationPage(
        id: String,
        project: String,
        before: String,
        reqId: String,
        agent: String? = null,
        until: String? = null
    ): String = frame("conversationPage") {
        put("id", id)
        put("project", project)
        put("before", before)
        until?.let { put("until", it) }
        put("reqId", reqId)
        agent?.let { put("agent", it) }
    }

    // A chat's pinned messages, from a Mac with "conversationPins".
    fun conversationPin(
        id: String,
        project: String,
        item: String,
        at: Long?,
        text: String,
        reqId: String
    ): String = frame("conversationPin") {
        put("id", id)
        put("project", project)
        put("item", item)
        at?.let { put("at", it) }
        put("text", text)
        put("reqId", reqId)
    }

    fun conversationUnpin(id: String, project: String, item: String, reqId: String): String =
        frame("conversationUnpin") {
            put("id", id)
            put("project", project)
            put("item", item)
            put("reqId", reqId)
        }

    // Videos of a chat's answers, from a Mac with "answerVideos".
    fun answerVideo(
        id: String,
        project: String,
        item: String,
        depth: String,
        quality: String?,
        reqId: String
    ): String = frame("answerVideo") {
        put("id", id)
        put("project", project)
        put("item", item)
        put("depth", depth)
        quality?.let { put("quality", it) }
        put("reqId", reqId)
    }

    fun answerVideoRemake(
        id: String,
        project: String,
        video: String,
        quality: String,
        reqId: String
    ): String = frame("answerVideoRemake") {
        put("id", id)
        put("project", project)
        put("video", video)
        put("quality", quality)
        put("reqId", reqId)
    }

    fun answerVideoRemove(id: String, video: String, reqId: String): String =
        frame("answerVideoRemove") {
            put("id", id)
            put("video", video)
            put("reqId", reqId)
        }

    /** With [whole], all of parts too long to come whole otherwise. */
    fun conversationDetail(
        id: String,
        project: String,
        item: String,
        reqId: String,
        agent: String? = null,
        whole: Boolean = false
    ): String = frame("conversationDetail") {
        put("id", id)
        put("project", project)
        put("item", item)
        put("reqId", reqId)
        agent?.let { put("agent", it) }
        if (whole) put("whole", true)
    }

    /**
     * Takes back the message at [at] of those a Claude tab has waiting from here, [queued]
     * oldest first. Only for a Mac whose `features` has "takeBack".
     */
    fun takeBack(
        project: String,
        terminalId: String,
        queued: List<String>,
        at: Int,
        reqId: String
    ): String = frame("takeBack") {
        put("project", project)
        put("terminalId", terminalId)
        putStrings("queued", queued)
        put("at", at)
        put("reqId", reqId)
    }

    /** An image attached to a prompt, from a Mac with "conversationImages". */
    fun conversationImage(
        id: String,
        project: String,
        item: String,
        index: Int,
        reqId: String,
        agent: String? = null
    ): String = frame("conversationImage") {
        put("id", id)
        put("project", project)
        put("item", item)
        put("index", index)
        put("reqId", reqId)
        agent?.let { put("agent", it) }
    }

    /**
     * The turns a tab's agent took that lpm can undo, newest first. Only for a Mac whose
     * `features` has "undoTurn", as are the three after it.
     */
    fun undoTurns(terminalId: String, reqId: String): String = frame("undoTurns") {
        put("terminalId", terminalId)
        put("reqId", reqId)
    }

    /**
     * What undoing the turn from [checkpoint] would do or, with [since], rewinding its chat to
     * before it; [paths], whether lpm keeps those files.
     */
    fun undoTurnPlan(
        checkpoint: String,
        reqId: String,
        paths: List<String> = emptyList(),
        since: Boolean = false
    ): String = frame("undoTurnPlan") {
        put("checkpoint", checkpoint)
        if (paths.isNotEmpty()) putStrings("paths", paths)
        if (since) put("since", true)
        put("reqId", reqId)
    }

    /** Takes back the turn's changes, or with [whole] puts every file back as it was before it. */
    fun undoTurn(terminalId: String, checkpoint: String, whole: Boolean, reqId: String): String =
        frame("undoTurn") {
            put("terminalId", terminalId)
            put("checkpoint", checkpoint)
            put("whole", whole)
            put("reqId", reqId)
        }

    /**
     * What undoing only what the turn from [checkpoint] did to the file at [path] would do.
     * Only for a Mac whose `features` has "undoFile", as is [undoFile].
     */
    fun undoFilePlan(terminalId: String, checkpoint: String, path: String, reqId: String): String =
        frame("undoFilePlan") {
            put("terminalId", terminalId)
            put("checkpoint", checkpoint)
            put("path", path)
            put("reqId", reqId)
        }

    fun undoFile(terminalId: String, checkpoint: String, path: String, reqId: String): String =
        frame("undoFile") {
            put("terminalId", terminalId)
            put("checkpoint", checkpoint)
            put("path", path)
            put("reqId", reqId)
        }

    /** The files back as they were before an undo, from the copy its reply named. */
    fun undoTurnRedo(terminalId: String, undo: String, reqId: String): String =
        frame("undoTurnRedo") {
            put("terminalId", terminalId)
            put("undo", undo)
            put("reqId", reqId)
        }

    /** What Claude Code's /status says in a tab, from a Mac with "agentStatus". */
    fun agentStatus(project: String, terminalId: String, reqId: String): String =
        frame("agentStatus") {
            put("project", project)
            put("terminalId", terminalId)
            put("reqId", reqId)
        }
}
