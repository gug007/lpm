package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

// Undoing an agent's turn from the files lpm saved as it started and ended (PROTOCOL.md,
// Undoing an agent's turn): the desktop's undoTurn/undoTurn.ts, iOS UndoTurn.swift.

/**
 * A turn the tab's agent took that lpm can undo: [at] epoch ms it started, [files] it
 * changed (null while it runs).
 */
data class TurnCheckpoint(val id: String, val at: Long, val files: Int?) {
    companion object {
        fun parse(o: JsonObject): TurnCheckpoint? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            return TurnCheckpoint(id, o.numberLong("at") ?: 0, o.int("files"))
        }
    }
}

/**
 * What undoing a turn would do. [applies]: its changes can be taken back alone, else only
 * every file going back to before the turn can. [later]: turns since that changed files
 * too. [headMoved]: commits were made since. [others]: another tab's agent has worked in
 * the folder since. [covered]: lpm keeps every one of the paths asked about.
 */
data class UndoPlan(
    val files: Int = 0,
    val applies: Boolean = true,
    val later: Int = 0,
    val headMoved: Boolean = false,
    val others: Boolean = false,
    val covered: Boolean = true
) {
    companion object {
        fun parse(o: JsonObject): UndoPlan = UndoPlan(
            files = o.int("files") ?: 0,
            applies = o.bool("applies") ?: false,
            later = o.int("later") ?: 0,
            headMoved = o.bool("headMoved") ?: false,
            others = o.bool("others") ?: false,
            covered = o.bool("covered") ?: false
        )
    }
}

/** A finished turn lpm can undo: its checkpoint and its prompt's first line. */
data class TurnUndo(val checkpoint: String, val prompt: String) {
    companion object {
        private const val QUOTED = 60

        /** The undo a turn starting at [item] offers, when lpm saved the files before it. */
        fun of(item: ConversationItem?): TurnUndo? {
            val text = item?.prompt ?: return null
            val checkpoint = item.checkpoint ?: return null
            return TurnUndo(checkpoint, firstLine(text))
        }

        fun firstLine(text: String): String {
            val line = text.trim().substringBefore('\n').trim()
            return if (line.length > QUOTED) line.take(QUOTED - 1).trimEnd() + "…" else line
        }
    }
}

/** A turn to undo, in the tab it ran in; [prompt] is null where no chat shows it. */
data class UndoTarget(
    val project: String,
    val terminal: String,
    val checkpoint: String,
    val prompt: String? = null
)

/** An undo waiting on the reader's yes. */
data class UndoTurnAsk(val target: UndoTarget, val plan: UndoPlan, val id: Long)

/**
 * What a turn's undo says once it's asked for, over its [terminal]'s tab: working on it,
 * done with an Undo ([undo]) and a line for the agent ([tell], the turn's prompt), or
 * why not ([error]).
 */
data class TurnToast(
    val id: Long,
    val terminal: String,
    val says: Says,
    val error: String? = null,
    val undo: String? = null,
    val tell: String? = null
) {
    enum class Says {
        Undoing,
        RewindingFiles,
        BringingBack,
        Undone,
        FilesRewound,
        FilesBack,
        Rewound,
        Wait,
        Failed
    }

    /** Still going: no buttons yet, and it stays up. */
    val busy: Boolean
        get() = says == Says.Undoing || says == Says.RewindingFiles || says == Says.BringingBack

    /** One that offers Undo stays long enough to reach it, as the desktop's does. */
    val visibleForMs: Long
        get() = if (undo == null) 6_000L else 10_000L
}
