package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead

/**
 * The answers being written in a question card's own field, each by its question and its
 * option: another question of the form can be looked at meanwhile, and a card scrolled away
 * or turned with the phone comes back with them (the desktop's askDrafts.ts). A field closes
 * once the Mac took its answer, which [AgentAsk.written] says by changing.
 */
@Stable
internal class AgentAskDrafts {
    /** A field, and the last answer the Mac had taken as it opened or its words went. */
    private data class Field(val box: String, val since: String?)

    private val texts = mutableStateMapOf<String, String>()
    private var opened by mutableStateOf<Field?>(null)
    private var sent by mutableStateOf<Field?>(null)

    private fun box(dialog: AgentDialog, option: AgentDialogOption) =
        "${dialog.question}\u0000${option.key}"

    private fun landed(box: String, written: String?): Boolean =
        sent?.let { it.box == box && it.since != written } == true

    private fun drafted(dialog: AgentDialog, option: AgentDialogOption, written: String?) =
        box(dialog, option).let { it in texts && !landed(it, written) }

    fun text(dialog: AgentDialog, option: AgentDialogOption): String =
        texts[box(dialog, option)] ?: option.text.orEmpty()

    fun edit(dialog: AgentDialog, option: AgentDialogOption, text: String) {
        texts[box(dialog, option)] = text
    }

    fun open(dialog: AgentDialog, option: AgentDialogOption, written: String?) {
        opened = Field(box(dialog, option), written)
    }

    /** Whether a tap opened [option]'s field, rather than the words waiting in it. */
    fun opened(dialog: AgentDialog, option: AgentDialogOption, written: String?): Boolean =
        opened == Field(box(dialog, option), written)

    /** The one of [boxes] whose field shows, if any. */
    fun shown(
        dialog: AgentDialog,
        boxes: List<AgentDialogOption>,
        written: String?
    ): AgentDialogOption? = boxes.firstOrNull { it.input && opened(dialog, it, written) }
        ?: boxes.firstOrNull { it.input && drafted(dialog, it, written) }

    /** A pick-many question's own choice, written and not added yet. */
    fun ownChoice(dialog: AgentDialog, written: String?): AgentDialogOption? =
        dialog.options.firstOrNull {
            it.input && it.checked != null && drafted(dialog, it, written)
        }

    /** [option]'s words are on their way. */
    fun send(dialog: AgentDialog, option: AgentDialogOption, written: String?) {
        sent = Field(box(dialog, option), written)
    }

    /** The Mac took an answer, now [written]: the field it came from is done with. */
    fun settle(written: String?) {
        val field = sent?.takeIf { it.since != written } ?: return
        texts -= field.box
        sent = null
    }

    fun close(dialog: AgentDialog, option: AgentDialogOption) {
        texts -= box(dialog, option)
        opened = null
    }

    /** Puts away what's written for [dialog]. */
    fun close(dialog: AgentDialog) {
        dialog.options.forEach { texts -= box(dialog, it) }
        opened = null
    }

    companion object {
        private fun Field?.saved() = listOf(this?.box, this?.since)

        private fun field(saved: List<String?>) = saved[0]?.let { Field(it, saved[1]) }

        val Saver = listSaver<AgentAskDrafts, String?>(
            save = { drafts ->
                drafts.opened.saved() + drafts.sent.saved() +
                    drafts.texts.flatMap { listOf(it.key, it.value) }
            },
            restore = { saved ->
                AgentAskDrafts().apply {
                    opened = field(saved.subList(0, 2))
                    sent = field(saved.subList(2, 4))
                    saved.drop(4).chunked(2).forEach { (box, text) ->
                        if (box != null && text != null) texts[box] = text
                    }
                }
            }
        )
    }
}

/** What's written for the questions of one wait: the same question asked again starts empty. */
@Composable
internal fun rememberAskDrafts(read: AgentDialogRead): AgentAskDrafts =
    rememberSaveable(read.terminalId, read.key, read.ts, saver = AgentAskDrafts.Saver) {
        AgentAskDrafts()
    }
