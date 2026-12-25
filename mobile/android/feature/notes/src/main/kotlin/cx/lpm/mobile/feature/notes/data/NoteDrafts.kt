package cx.lpm.mobile.feature.notes.data

import androidx.compose.ui.graphics.ImageBitmap
import cx.lpm.mobile.core.data.mac.MacRecord
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionState
import cx.lpm.mobile.feature.notes.composer.NoteDraft
import cx.lpm.mobile.feature.notes.composer.PendingNoteAttachment
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update

/** The chat a draft was written in, on the Mac it belongs to. */
data class NoteDraftKey(val mac: String, val project: String, val chatId: String)

/**
 * What a Mac's drafts are kept under: a machine opened through a Mac gets a new local id
 * with every visit.
 */
internal val MacRecord.draftsId: String get() = via?.let { "${it.macId}/${it.slug}" } ?: localId

internal val MacSession.draftsId: String get() = state.value.activeRecord?.draftsId.orEmpty()

internal fun MacSession.noteDraftKey(project: String, chatId: String) =
    NoteDraftKey(draftsId, project, chatId)

/**
 * What is written in each chat but not sent yet, for as long as the app runs (iOS
 * `NoteDraftStore`). Kept outside [NotesStore], which starts over when the phone turns to
 * another Mac, and only in memory: a draft can hold a password, and no note's text is ever
 * written to the phone's disk.
 */
@Singleton
class NoteDrafts @Inject constructor() {
    private val all = MutableStateFlow<Map<NoteDraftKey, NoteDraft>>(emptyMap())
    private var nextId = 0L

    fun current(key: NoteDraftKey): NoteDraft = all.value[key] ?: NoteDraft()

    fun draft(key: NoteDraftKey): Flow<NoteDraft> =
        all.map { it[key] ?: NoteDraft() }.distinctUntilChanged()

    /** The chats of [project] with something written; quiet while only the words change. */
    fun written(mac: String, project: String): Flow<Set<String>> = all
        .map { drafts ->
            drafts.filter { (key, draft) ->
                key.mac == mac && key.project == project && draft.hasContent
            }.keys.mapTo(mutableSetOf()) { it.chatId }.toSet()
        }
        .distinctUntilChanged()

    /** Changes a draft; one left with nothing in it is forgotten. */
    fun edit(key: NoteDraftKey, change: (NoteDraft) -> NoteDraft) = all.update { drafts ->
        val next = change(drafts[key] ?: NoteDraft())
        if (next == NoteDraft()) drafts - key else drafts + (key to next)
    }

    /** The chat is gone, and what was written in it with it. */
    fun drop(key: NoteDraftKey) = all.update { it - key }

    /** The Mac was removed from the phone, and the machines opened through it with it. */
    fun forget(mac: String) = all.update { drafts ->
        drafts.filterKeys { it.mac != mac && !it.mac.startsWith("$mac/") }
    }

    /** Forgets the drafts of each Mac that leaves the phone, and the demo's with the demo. */
    suspend fun followRemovals(state: Flow<SessionState>) {
        var saved = emptySet<String>()
        var demo = emptySet<String>()
        state.map { s -> s.demoMode to s.macs.mapTo(mutableSetOf()) { it.draftsId }.toSet() }
            .distinctUntilChanged()
            .collect { (demoMode, macs) ->
                if (demoMode) {
                    demo = macs
                } else {
                    (saved - macs + demo).forEach(::forget)
                    saved = macs
                    demo = emptySet()
                }
            }
    }

    // files

    /** A place for a file on its way in, so files keep their order however they load. */
    fun reserve(key: NoteDraftKey, name: String, mimeType: String): Long {
        val id = nextId++
        edit(key) { it.copy(pending = it.pending + PendingNoteAttachment(id, name, mimeType)) }
        return id
    }

    fun fill(key: NoteDraftKey, id: Long, data: ByteArray, thumbnail: ImageBitmap?) = edit(key) {
        it.copy(
            pending = it.pending.map { file ->
                if (file.id == id) file.filled(data, thumbnail) else file
            }
        )
    }

    fun dropFile(key: NoteDraftKey, id: Long) = edit(key) { draft ->
        draft.copy(pending = draft.pending.filterNot { it.id == id })
    }

    /** Too large for the link: it goes, and the composer says why. */
    fun refuse(key: NoteDraftKey, id: Long) = edit(key) { draft ->
        draft.copy(
            pending = draft.pending.filterNot { it.id == id },
            warning = NotesStore.TOO_LARGE
        )
    }
}
