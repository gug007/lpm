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
 * A file an undo puts back, with what the agent did to it. [created]: it wasn't there
 * before, so undoing deletes it. [deleted]: the agent did, so undoing brings it back.
 * [from]: the name it had before the agent renamed it, which undoing gives back.
 */
data class UndoFile(
    val path: String,
    val added: Int = 0,
    val removed: Int = 0,
    val created: Boolean = false,
    val deleted: Boolean = false,
    val from: String? = null
) {
    companion object {
        fun parse(o: JsonObject): UndoFile? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            return UndoFile(
                path = path,
                added = o.int("added") ?: 0,
                removed = o.int("removed") ?: 0,
                created = o.bool("created") ?: false,
                deleted = o.bool("deleted") ?: false,
                from = o.string("from")?.takeIf { it.isNotEmpty() }
            )
        }

        /** What each of [files] is called: its name alone, but where two have the same. */
        fun names(files: List<UndoFile>): List<String> {
            val names = files.map { it.path.substringAfterLast('/').ifEmpty { it.path } }
            val shared = names.groupingBy { it }.eachCount()
            return files.zip(names) { file, name -> if (shared[name] == 1) name else file.path }
        }
    }
}

/**
 * What undoing a turn would do. [applies]: its changes can be taken back alone, else only
 * every file going back to before the turn can. [later]: turns since that changed files
 * too. [headMoved]: commits were made since. [others]: another tab's agent has worked in
 * the folder since. [covered]: lpm keeps every one of the paths asked about; [uncovered],
 * those it doesn't, which stay as they are. [list]: the first of the [files]; none from an
 * older Mac. [since]: it's of every turn the chat took from this one on, as asked; an older
 * Mac answers for this turn alone.
 */
data class UndoPlan(
    val files: Int = 0,
    val applies: Boolean = true,
    val later: Int = 0,
    val headMoved: Boolean = false,
    val others: Boolean = false,
    val covered: Boolean = true,
    val list: List<UndoFile> = emptyList(),
    val uncovered: List<String> = emptyList(),
    val since: Boolean = false
) {
    /** How many files it changes beyond those the [list] names. */
    val unlisted: Int get() = if (list.isEmpty()) 0 else maxOf(0, files - list.size)

    companion object {
        fun parse(o: JsonObject): UndoPlan = UndoPlan(
            files = o.int("files") ?: 0,
            applies = o.bool("applies") ?: false,
            later = o.int("later") ?: 0,
            headMoved = o.bool("headMoved") ?: false,
            others = o.bool("others") ?: false,
            covered = o.bool("covered") ?: false,
            list = o.objects("list").orEmpty().mapNotNull(UndoFile::parse),
            uncovered = o.strings("uncovered").orEmpty(),
            since = o.bool("since") ?: false
        )
    }
}

/**
 * A finished turn lpm can undo: its checkpoint, its prompt's first line, and the files the
 * agent says it edited, of which lpm may not have a copy.
 */
data class TurnUndo(
    val checkpoint: String,
    val prompt: String,
    val paths: List<String> = emptyList()
) {
    companion object {
        private const val QUOTED = 60

        /** The undo a turn starting at [item] offers, when lpm saved the files before it. */
        fun of(item: ConversationItem?, paths: () -> List<String> = { emptyList() }): TurnUndo? {
            val text = item?.prompt ?: return null
            val checkpoint = item.checkpoint ?: return null
            return TurnUndo(checkpoint, firstLine(text), paths())
        }

        fun firstLine(text: String): String {
            val line = text.trim().substringBefore('\n').trim()
            return if (line.length > QUOTED) line.take(QUOTED - 1).trimEnd() + "…" else line
        }
    }
}

/**
 * A turn to undo, in the tab it ran in; [prompt] is null where no chat shows it. With
 * [file], only what the turn did to that one. [paths]: the files the turn's edits name.
 */
data class UndoTarget(
    val project: String,
    val terminal: String,
    val checkpoint: String,
    val prompt: String? = null,
    val file: File? = null,
    val paths: List<String> = emptyList()
) {
    /** The [path] the chat names it by, its [name], and it [from] the project's folder. */
    data class File(val path: String, val name: String, val from: String)
}

/** An undo waiting on the reader's yes. */
data class UndoTurnAsk(val target: UndoTarget, val plan: UndoPlan, val id: Long)

/**
 * What a turn's undo says once it's asked for, over its [terminal]'s tab: working on it,
 * done with an Undo ([undo]) and a line for the agent ([tell], the turn's prompt), or
 * why not ([error]). [file]: only that one of its files. A rewind says so too, with
 * [Says.FilesStayed] when Claude went back but the files couldn't.
 */
data class TurnToast(
    val id: Long,
    val terminal: String,
    val says: Says,
    val error: String? = null,
    val undo: String? = null,
    val tell: String? = null,
    val file: UndoTarget.File? = null
) {
    enum class Says {
        Undoing,
        RewindingFiles,
        BringingBack,
        Undone,
        FilesRewound,
        FilesBack,
        Rewound,
        FilesStayed,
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
