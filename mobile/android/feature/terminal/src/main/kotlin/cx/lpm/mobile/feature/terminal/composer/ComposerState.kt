package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.ui.graphics.ImageBitmap
import cx.lpm.mobile.core.model.promptWithFiles
import java.util.UUID

/**
 * One queued attachment in the composer: an image (photos, camera, clipboard), a
 * video (photos) or any file. It uploads to the Mac as soon as it's added; the
 * returned Mac path is held here and appended to the outgoing message on send,
 * never shown in the text field.
 */
data class Attachment(
    val kind: Kind,
    val filename: String,
    val mime: String,
    /** A small preview for image and video chips (null for files). */
    val thumbnail: ImageBitmap? = null,
    val status: Status = Status.Uploading,
    /** How much of a file sent in pieces has reached the Mac, 0..1. */
    val progress: Double? = null,
    /**
     * Per-upload id the server echoes, matching this chip's reply regardless of
     * order. Changes on retry so a late reply for a superseded attempt is ignored.
     */
    val reqId: String = "",
    val id: String = UUID.randomUUID().toString()
) {
    enum class Kind { Image, Video, File }

    sealed interface Status {
        data object Uploading : Status

        /** `path` is where the file landed on the Mac. */
        data class Uploaded(val path: String) : Status

        data class Failed(val message: String) : Status
    }

    val macPath: String? get() = (status as? Status.Uploaded)?.path
    val isPending: Boolean get() = status == Status.Uploading
    val isFailed: Boolean get() = status is Status.Failed
}

/**
 * One prepared prompt: its own text and attachments. A terminal can hold several
 * (the tab strip), each edited independently.
 */
data class ComposerTab(
    val text: String = "",
    val attachments: List<Attachment> = emptyList(),
    val id: String = UUID.randomUUID().toString(),
    /** The sent prompt this one takes the place of: Send rewinds Claude Code to before it. */
    val editing: ComposerEdit? = null,
    /**
     * The to-do this prompt is, put in the tab's prompt box to be read and sent: sending it
     * runs that to-do.
     */
    val todo: String? = null,
    /**
     * Since when this prompt was queued before it was taken off to edit: Send when done puts
     * it back in that place.
     */
    val queuedAt: Long? = null,
    /**
     * The saved draft this prompt was opened from (its history id), until it's cleared or
     * written over: sent, it is that draft, which leaves Drafts.
     */
    val draft: String? = null
) {
    /**
     * This prompt saying [text]; one that was cleared is no to-do's and has no place, and
     * one written over is no draft's either.
     */
    fun saying(text: String) = copy(
        text = text,
        todo = todo.takeIf { text.isNotBlank() },
        queuedAt = queuedAt.takeIf { text.isNotBlank() },
        draft = draft?.takeIf { text.isNotBlank() && !writtenOver(this.text, text) }
    )

    /** The same prompt in other words, the draft it was opened from still its own. */
    fun reworded(text: String) = saying(text).copy(draft = draft)

    val preview: String
        get() {
            val trimmed = text.trim()
            if (trimmed.isNotEmpty()) return trimmed.takeCodePoints(PREVIEW_LENGTH)
            if (attachments.isNotEmpty()) {
                return "${attachments.size} attachment${if (attachments.size == 1) "" else "s"}"
            }
            return "Empty"
        }

    private companion object {
        const val PREVIEW_LENGTH = 24
    }
}

/** One arriving rewrite variant for the picker; `text` on success, `error` on failure. */
data class TransformVariant(
    val idx: Int,
    val text: String?,
    val error: String?,
    val id: String = UUID.randomUUID().toString()
)

/**
 * Whether the active tab can be sent, and the message body to send (text plus the
 * uploaded attachments' Mac paths, in chip order).
 */
sealed interface SendState {
    data class Ready(val body: String) : SendState

    /** An upload is still in flight. */
    data object Pending : SendState

    /** Sendable, but some failed uploads were left out. */
    data class DroppedFailures(val body: String) : SendState

    data object Empty : SendState
}

/** A terminal's composer: its prompt tabs plus the in-flight AI rewrite. */
data class ComposerState(
    val tabs: List<ComposerTab> = listOf(ComposerTab()),
    val activeIndex: Int = 0,
    val transforming: Boolean = false,
    val showVariants: Boolean = false,
    val variants: List<TransformVariant> = emptyList(),
    val transformError: String? = null,
    /** Why an attachment couldn't be sent, when retrying won't help. */
    val uploadError: String? = null,
    /** What the next prompt asks the agent for instead of a text answer. */
    val answer: AnswerKind? = null,
    /** Prompts sent while the Mac was away, in the order they were sent. */
    val waiting: List<WaitingPrompt> = emptyList(),
    /** Counts the asks to focus the field from elsewhere: the agent was told no. */
    val focusAsked: Int = 0,
    /** A prompt closed a moment ago, while its toast offers it back. */
    val closed: ClosedPrompt? = null,
    /** Words of the chat just went to the project's to-dos, or couldn't. */
    val todoNotice: TodoNotice? = null
) {
    /** Every attachment a prompt holds, the one closed a moment ago's among them. */
    val heldAttachments: List<Attachment>
        get() = (tabs + listOfNotNull(closed?.tab)).flatMap { it.attachments }

    /** Every prompt, the one closed a moment ago too, with its attachments changed. */
    internal fun attaching(change: (List<Attachment>) -> List<Attachment>) = copy(
        tabs = tabs.map { it.copy(attachments = change(it.attachments)) },
        closed = closed?.let {
            it.copy(tab = it.tab.copy(attachments = change(it.tab.attachments)))
        }
    )

    val activeTab: ComposerTab get() = tabs.getOrNull(activeIndex) ?: ComposerTab()

    /** The sent prompt the prompt on screen takes the place of. */
    val editing: ComposerEdit? get() = tabs.getOrNull(activeIndex)?.editing
    val text: String get() = tabs.getOrNull(activeIndex)?.text.orEmpty()
    val attachments: List<Attachment> get() = tabs.getOrNull(activeIndex)?.attachments.orEmpty()

    /**
     * Blocked while any attachment is still uploading; failed attachments are
     * dropped from the body.
     */
    val sendState: SendState
        get() {
            val tab = activeTab
            if (tab.attachments.any { it.isPending }) return SendState.Pending
            val paths = tab.attachments.mapNotNull { it.macPath }
            val hadFailures = tab.attachments.any { it.isFailed }
            val body = promptWithFiles(tab.text, paths)
            if (body.isBlank()) return SendState.Empty
            return if (hadFailures) SendState.DroppedFailures(body) else SendState.Ready(body)
        }
}

/** At most `count` code points, so a preview never splits a surrogate pair. */
internal fun String.takeCodePoints(count: Int): String {
    if (codePointCount(0, length) <= count) return this
    return substring(0, offsetByCodePoints(0, count))
}
