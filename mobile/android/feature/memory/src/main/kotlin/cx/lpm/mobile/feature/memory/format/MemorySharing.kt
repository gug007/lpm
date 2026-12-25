package cx.lpm.mobile.feature.memory.format

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.memory.R

/**
 * Copies have no memory of their own: an original and all its copies share one. Who else
 * loses a session deleted from a project's list (iOS `MemorySharing`, the desktop's
 * memorySharing.ts).
 */
sealed interface MemorySharing {
    data class One(val label: String) : MemorySharing

    data class Two(val first: String, val second: String) : MemorySharing

    data class OriginalAndCopies(val original: String, val copies: Int) : MemorySharing

    data class Copies(val original: String, val copies: Int) : MemorySharing
}

/** Null when nobody else has it. */
fun memorySharing(project: String, projects: List<Project>): MemorySharing? {
    val mine = projects.firstOrNull { it.name == project } ?: return null
    val original = if (mine.isDuplicate) mine.parentName else mine.name
    val copies = projects.filter { it.parentName == original && it.name != project }
        .map { it.label }
    val originalLabel = projects.firstOrNull { it.name == original }?.label ?: original
    val named = if (mine.isDuplicate) listOf(originalLabel) + copies else copies
    return when {
        named.isEmpty() -> null
        named.size == 1 -> MemorySharing.One(named[0])
        named.size == 2 -> MemorySharing.Two(named[0], named[1])
        mine.isDuplicate -> MemorySharing.OriginalAndCopies(originalLabel, copies.size)
        else -> MemorySharing.Copies(originalLabel, copies.size)
    }
}

/** [message] with who else loses the session under it. */
@Composable
internal fun withSharing(message: String, sharing: MemorySharing?): String {
    val note = when (sharing) {
        null -> return message

        is MemorySharing.One -> stringResource(R.string.memory_shared_one, sharing.label)

        is MemorySharing.Two ->
            stringResource(R.string.memory_shared_two, sharing.first, sharing.second)

        is MemorySharing.OriginalAndCopies -> pluralStringResource(
            R.plurals.memory_shared_original_and_copies,
            sharing.copies,
            sharing.original,
            sharing.copies
        )

        is MemorySharing.Copies -> pluralStringResource(
            R.plurals.memory_shared_copies,
            sharing.copies,
            sharing.original,
            sharing.copies
        )
    }
    return message + "\n\n" + note
}
