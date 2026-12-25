package cx.lpm.mobile.feature.git.data

import cx.lpm.mobile.core.model.CommitCarry
import cx.lpm.mobile.core.model.CommitFileChanges
import cx.lpm.mobile.core.model.CommitPick
import cx.lpm.mobile.core.model.GitFile
import cx.lpm.mobile.core.model.ticked

/**
 * A commit being written (iOS `CommitDraft`): its message, the files left out of it, those
 * with only some changes in it, and the message the Mac last [drafted] with the [typed]
 * one it took the place of.
 */
data class CommitDraft(
    val message: String = "",
    // Files the user unchecked: everything else stays selected, so new changes are
    // picked up and deselections survive a refresh.
    val deselected: Set<String> = emptySet(),
    val drafted: String? = null,
    val picks: Map<String, CommitPick> = emptyMap(),
    /** Files that changed under their ticks, so that one had no change to go to. */
    val moved: Set<String> = emptySet(),
    val typed: String? = null
) {
    /** The typed message the Mac's replaced, to put it back; null once that one is edited. */
    val replaced: String?
        get() = typed?.takeIf { message == drafted && it != message && it.isNotBlank() }

    /**
     * The message the Mac wrote goes in the box. One it wrote before, left as it was, isn't
     * worth keeping: the typed one before it still is.
     */
    fun take(written: String): CommitDraft = copy(
        message = written,
        drafted = written,
        typed = if (message == drafted) typed else message
    )

    fun putBack(): CommitDraft = replaced?.let { copy(message = it) } ?: this

    val isEmpty: Boolean
        get() = message.isBlank() && deselected.isEmpty() && picks.values.none { it.leavesSome }

    fun includes(path: String): Boolean = path !in deselected

    /** The file is in the commit without some of its changes. */
    fun inPart(path: String): Boolean = picks[path]?.leavesSome == true

    /** The whole file in or out, whatever was ticked in it. */
    fun include(path: String, included: Boolean): CommitDraft = copy(
        deselected = if (included) deselected - path else deselected + path,
        picks = picks - path,
        moved = moved - path
    )

    /** A tap on the file's checkmark: one with changes left out takes them all. */
    fun toggle(path: String): CommitDraft = include(path, inPart(path) || !includes(path))

    /** With no tick left, the file is out. */
    private fun pick(pick: CommitPick): CommitDraft {
        val next = include(pick.path, pick.ticked.isNotEmpty())
        return if (pick.ticked.isEmpty()) next else next.copy(picks = picks + (pick.path to pick))
    }

    fun toggleChange(path: String, file: CommitFileChanges, index: Int): CommitDraft {
        val before = file.ticked(picks[path], includes(path))
        val ticked = if (index in before) before - index else before + index
        return pick(CommitPick(path, file.stamp, ticked, file.changes))
    }

    /**
     * The picked file was read again (null when it only goes in whole now): its ticks go
     * to the same changes.
     */
    fun follow(path: String, file: CommitFileChanges?, by: CommitCarry): CommitDraft {
        val picked = picks[path] ?: return this
        if (file?.stamp == picked.stamp) return this
        val next = file?.let { picked.carried(it, by) }
        val draft = next?.let { pick(it.pick) } ?: include(path, false)
        return if (next?.lost == false) draft else draft.copy(moved = draft.moved + path)
    }

    /** The file's ticks were on screen, whatever it went through. */
    fun lookedAt(path: String): CommitDraft = copy(moved = moved - path)

    /**
     * What goes in of the project's changed [files]: these whole, and the ticked changes
     * of those.
     */
    fun contents(files: List<GitFile>): Pair<List<String>, List<CommitPick>> {
        val paths = files.map { it.path }.filter(::includes)
        return paths.filter { it !in picks } to paths.mapNotNull { picks[it] }
    }
}
