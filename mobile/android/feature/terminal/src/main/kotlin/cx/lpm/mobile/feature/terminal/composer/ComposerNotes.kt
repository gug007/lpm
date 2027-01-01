package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.terminals.NoteMentions
import cx.lpm.mobile.core.data.terminals.NoteMentionsStore
import cx.lpm.mobile.core.model.MentionNote
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch

/** The project's notes in the @-mention menu, and the one picked going in the prompt. */
internal class ComposerNotes(
    private val store: NoteMentionsStore?,
    private val project: String,
    private val scope: CoroutineScope,
    private val insert: (String) -> Unit
) {
    val known: Flow<NoteMentions> = store?.state ?: flowOf(NoteMentions())

    /** Reads them as an "@" is typed, and for the words after it. */
    fun follow(fragments: Flow<String?>) {
        val store = store ?: return
        scope.launch {
            fragments.distinctUntilChanged().filterNotNull().collect { fragment ->
                launch { store.read(project, fragment) }
            }
        }
    }

    fun pick(note: MentionNote) = insert(note.block)
}
