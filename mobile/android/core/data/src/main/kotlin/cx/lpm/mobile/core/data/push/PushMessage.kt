package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.AgentAskDetails
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.obj
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.model.strings
import java.security.GeneralSecurityException
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/**
 * Opens an lpm push blob (iOS `PushPayload.open`): base64 `nonce(12) || ciphertext ||
 * tag(16)`, AES-256-GCM under the shared push key, decoded to its JSON object. Null on
 * any failure, so garbage is dropped rather than shown.
 */
object PushCrypto {
    private const val NONCE_BYTES = 12
    private const val TAG_BITS = 128

    fun open(blob: String, key: ByteArray): JsonObject? {
        val sealed = try {
            Base64.getDecoder().decode(blob)
        } catch (e: IllegalArgumentException) {
            return null
        }
        if (key.size != 32 || sealed.size <= NONCE_BYTES) return null
        val plain = try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                SecretKeySpec(key, "AES"),
                GCMParameterSpec(TAG_BITS, sealed, 0, NONCE_BYTES)
            )
            cipher.doFinal(sealed, NONCE_BYTES, sealed.size - NONCE_BYTES)
        } catch (e: GeneralSecurityException) {
            return null
        }
        return try {
            Json.parseToJsonElement(plain.decodeToString()) as? JsonObject
        } catch (e: SerializationException) {
            null
        }
    }
}

/** Which of Settings → Notifications' kinds a push belongs to; one channel each. */
enum class PushKind {
    Waiting,
    Done,
    Error,
    AutomationStarted,
    AutomationDone,
    AutomationError,
    WeeklyRecap
}

/**
 * An agent or automation alert, as the notification shows it (iOS
 * `NotificationService.rewritten`): the project the way the Mac's sidebar names it,
 * then "<terminal> — <what happened>".
 */
data class PushAlert(
    val serverId: String?,
    val project: String,
    val title: String,
    val body: String,
    val kind: PushKind,
    val target: String?,
    val terminalId: String?,
    val automationId: String?,
    val statusKey: String,
    val status: String,
    /** The alert's own report time, which an answer names back. */
    val ts: Long? = null,
    /**
     * The buttons it offers, "Don't ask again" after Allow and Deny when the prompt has
     * it; only a terminal alert that names its terminal and report.
     */
    val actions: List<AgentAnswerAction> = emptyList(),
    /** The words a finished agent ended its turn on, most often its question. */
    val summary: String? = null,
    /** A finished turn's whole answer, as Markdown, cut to fit one push. */
    val answer: String? = null,
    /** The files the turn left changed, the most changed first. */
    val files: List<PushChangedFile> = emptyList(),
    /** How many files changed in all; [files] names at most a few. */
    val changedFiles: Int = 0,
    /** What a permission prompt's Allow approves, read off the Mac's screen. */
    val dialog: PushDialog? = null,
    /** A question's choices and its text box, which its buttons answer. */
    val choices: PushChoices? = null,
    /** An automation's question, which its buttons answer (`answerJobQuestion`). */
    val ask: PushAsk? = null,
    /** Who the alert is from: the agent's tab ("Claude") or the automation. */
    val terminal: String = ""
) {
    /** Which question the alert asks; null when it asks none. */
    val questionId: String? get() = dialog?.id ?: choices?.id ?: ask?.id

    /**
     * What the Mac needs to take an answer to this alert. A question's button
     * names the choice or text box it answers (`option`).
     */
    fun answer(
        action: AgentAnswerAction,
        text: String? = null,
        option: String? = null
    ): AgentAnswer? {
        if (action !in actions) return null
        if (action == AgentAnswerAction.Pick ||
            action == AgentAnswerAction.Input ||
            action == AgentAnswerAction.Always
        ) {
            return reportAnswer(action, text)?.copy(
                dialog = choices?.id ?: dialog?.id ?: return null,
                option = option?.takeIf { it.isNotEmpty() } ?: return null
            )
        }
        return reportAnswer(action, text)
    }

    private fun reportAnswer(action: AgentAnswerAction, text: String?): AgentAnswer? {
        return AgentAnswer(
            serverId = serverId,
            project = project,
            terminalId = terminalId ?: return null,
            key = statusKey,
            ts = ts ?: return null,
            action = action,
            text = text,
            dialog = dialog?.id?.takeUnless { action == AgentAnswerAction.Reply },
            option = dialog?.allowKey?.takeIf { action == AgentAnswerAction.Allow }
        )
    }

    companion object {
        fun parse(o: JsonObject): PushAlert? {
            val project = o.string("project")?.takeIf { it.isNotEmpty() } ?: return null
            val terminal = o.string("terminal").orEmpty()
            val status = o.string("status").orEmpty()
            val target = o.string("target")?.takeIf { it.isNotEmpty() }
            val label = o.string("projectLabel").orEmpty()
            val terminalId = o.string("terminalId")?.takeIf { it.isNotEmpty() }
            val key = o.string("key").orEmpty()
            val ts = o.long("ts")
            val answerable = target != "automation" && terminalId != null && key.isNotEmpty() &&
                ts != null
            val changes = changesText(o.obj("changes"))
            val dialog = if (status == "Waiting") PushDialog.parse(o.obj("dialog")) else null
            val choices = if (status == "Waiting" && dialog == null) {
                PushChoices.parse(o.obj("dialog"))
            } else {
                null
            }
            val ask = if (target == "automation" &&
                PushAsk.ACTION in o.strings("actions").orEmpty()
            ) {
                PushAsk.parse(o.obj("ask"))
            } else {
                null
            }
            return PushAlert(
                serverId = o.string("serverId")?.takeIf { it.isNotEmpty() },
                project = project,
                title = label.ifEmpty { project },
                body = dialog?.headline(terminal)
                    ?: choices?.headline(terminal)
                    ?: ask?.let { body(terminal, "Waiting for your answer") }
                    ?: (body(terminal, status) + changes?.let { " · $it" }.orEmpty()),
                kind = kind(target, status),
                target = target,
                terminalId = terminalId,
                automationId = o.string("automationId")?.takeIf { it.isNotEmpty() },
                statusKey = key,
                status = status,
                ts = ts,
                actions = if (answerable) {
                    val offered = AgentAnswerAction.offered(o.strings("actions").orEmpty())
                    offered.filter {
                        when (it) {
                            AgentAnswerAction.Pick -> choices != null

                            AgentAnswerAction.Input ->
                                (choices?.inputKey ?: dialog?.inputKey) != null

                            else -> true
                        }
                    } + listOfNotNull(
                        AgentAnswerAction.Always.takeIf {
                            AgentAnswerAction.Allow in offered && dialog?.always != null
                        }
                    )
                } else {
                    emptyList()
                },
                summary = o.string("summary")?.takeIf { it.isNotEmpty() },
                answer = o.string("answer")?.takeIf { it.isNotBlank() },
                files = o.objects("files").orEmpty().mapNotNull(PushChangedFile::parse),
                changedFiles = o.obj("changes")?.int("files") ?: 0,
                dialog = dialog,
                choices = choices,
                ask = ask,
                terminal = terminal
            )
        }

        /** "4 files, +143 −21": what the project's uncommitted changes come to. */
        fun changesText(changes: JsonObject?): String? {
            val files = changes?.int("files")?.takeIf { it > 0 } ?: return null
            val added = changes.int("added") ?: 0
            val removed = changes.int("removed") ?: 0
            return "$files ${if (files == 1) "file" else "files"}, +$added −$removed"
        }

        private fun body(terminal: String, status: String): String {
            val phrase = when (status) {
                "Waiting" -> "Agent is waiting for you"
                "Done" -> "Agent finished"
                "Error" -> "Agent hit an error"
                "Paused" -> "Agent is paused"
                else -> status
            }
            return if (terminal.isEmpty()) phrase else "$terminal — $phrase"
        }

        // An automation's status is the Mac's sentence ("Automation finished · …").
        private fun kind(target: String?, status: String): PushKind = when {
            target != "automation" -> when (status) {
                "Waiting" -> PushKind.Waiting
                "Error" -> PushKind.Error
                else -> PushKind.Done
            }

            status.startsWith("Automation started") ||
                status.startsWith("Automation found work") -> PushKind.AutomationStarted

            status.startsWith("Automation finished") -> PushKind.AutomationDone

            else -> PushKind.AutomationError
        }
    }
}

/**
 * What a permission prompt's notification says Allow approves (iOS `AgentAlertDialog`,
 * PROTOCOL.md a `Waiting` alert's `dialog`): the question, the lines about it (the
 * command, the file), the highlighted choice Enter picks and the yes that also stops
 * the question coming back.
 */
data class PushDialog(
    val id: String,
    val question: String,
    val details: List<String>,
    val allow: String,
    val allowKey: String,
    /** The no that takes words, to tell the agent what to do instead. */
    val inputKey: String? = null,
    /** Its button's name: "Tell Claude". */
    val input: String = "",
    val always: Always? = null
) {
    /**
     * "Don't ask again for commands that start with `npm test`": the choice's key, and
     * its button's name as the Mac shortened it.
     */
    data class Always(val key: String, val label: String)

    /** "Tell Claude…": the button that writes what to do instead. */
    val inputTitle: String
        get() = input.trim().ifEmpty { "Tell the agent" } + "…"

    /** "Claude — Do you want to proceed?" */
    fun headline(terminal: String): String {
        val asked = question.ifEmpty { "Agent is waiting for you" }
        return if (terminal.isEmpty()) asked else "$terminal — $asked"
    }

    val text: String
        get() = lines.joinToString("\n")

    /** The live card's one line, which falls back on the question when no line is about it. */
    val subject: String
        get() {
            val asked = question.takeIf { details.isEmpty() && it.isNotEmpty() }
            val shown = AgentAskDetails.of(lines)
            val about = asked ?: shown.aboutText(" · ", ABOUT_ROOM)
            return shown.withKept(about).joinToString(" · ")
        }

    /** The lines about what is asked, and what Allow picks when that isn't a plain "Yes". */
    val lines: List<String>
        get() = if (allow.isNotEmpty() && !allow.equals("yes", ignoreCase = true)) {
            details + "Allow picks “$allow”"
        } else {
            details
        }

    companion object {
        /** How much of what it's about shows where its last lines have to show too. */
        const val ABOUT_ROOM = 320

        fun parse(o: JsonObject?): PushDialog? {
            o ?: return null
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val allowKey = o.string("allowKey")?.takeIf { it.isNotEmpty() } ?: return null
            return PushDialog(
                id = id,
                question = o.string("question").orEmpty(),
                details = o.strings("details").orEmpty().filter { it.isNotEmpty() },
                allow = o.string("allow").orEmpty(),
                allowKey = allowKey,
                inputKey = o.string("inputKey")?.takeIf { it.isNotEmpty() },
                input = o.string("input").orEmpty(),
                always = o.obj("always")?.let { always ->
                    val key = always.string("key")?.takeIf { it.isNotEmpty() }
                    val label = always.string("label")?.trim()?.takeIf { it.isNotEmpty() }
                    if (key != null && label != null) Always(key, label) else null
                }
            )
        }
    }
}

/** A file a finished turn left changed, with the lines it adds and removes. */
data class PushChangedFile(val path: String, val added: Int, val removed: Int) {
    val name: String get() = path.substringAfterLast('/')
    val directory: String get() = path.substringBeforeLast('/', "")

    companion object {
        fun parse(o: JsonObject): PushChangedFile? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            return PushChangedFile(path, o.int("added") ?: 0, o.int("removed") ?: 0)
        }
    }
}

/**
 * A withdrawal: the status entries a Mac no longer has, whose notifications should
 * go (iOS `AppDelegate.didReceiveRemoteNotification`).
 */
data class PushClear(val serverId: String?, val entries: Set<StatusIdentity>) {
    companion object {
        fun parse(o: JsonObject): PushClear? {
            val clears = o.objects("clear") ?: return null
            val entries = clears.mapNotNull { entry ->
                val project = entry.string("project") ?: return@mapNotNull null
                val key = entry.string("key") ?: return@mapNotNull null
                StatusIdentity(project, key)
            }.toSet()
            if (entries.isEmpty()) return null
            return PushClear(o.string("serverId")?.takeIf { it.isNotEmpty() }, entries)
        }
    }
}

/** A delivered notification's (project, status entry key) pair. */
data class StatusIdentity(val project: String, val key: String)

/**
 * Whether a notification from `a` may be touched by news from `b`: equal when both
 * carry an id, and a match when either lacks one (an older Mac sends none).
 */
fun serverIdsMatch(a: String?, b: String?): Boolean =
    a.isNullOrEmpty() || b.isNullOrEmpty() || a == b
