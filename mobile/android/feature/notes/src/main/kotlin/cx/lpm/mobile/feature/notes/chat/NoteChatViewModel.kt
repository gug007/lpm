package cx.lpm.mobile.feature.notes.chat

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.dictation.plusDictated
import cx.lpm.mobile.core.data.dictation.projectHint
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.NoteAttachment
import cx.lpm.mobile.core.model.NoteMessage
import cx.lpm.mobile.core.navigation.NoteChatKey
import cx.lpm.mobile.feature.notes.composer.NoteDraft
import cx.lpm.mobile.feature.notes.composer.NoteFileRead
import cx.lpm.mobile.feature.notes.composer.NoteMedia
import cx.lpm.mobile.feature.notes.data.NoteAttachmentDraft
import cx.lpm.mobile.feature.notes.data.NoteAttachments
import cx.lpm.mobile.feature.notes.data.NoteDraftKey
import cx.lpm.mobile.feature.notes.data.NotesStore
import cx.lpm.mobile.feature.notes.data.noteDraftKey
import cx.lpm.mobile.feature.notes.data.notesKey
import cx.lpm.mobile.feature.notes.format.NotesClock
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/**
 * One notebook chat (iOS `NotesChatView` and its `NotesComposer`): the transcript,
 * paged backwards, and the note being written with the files queued for it. Images
 * are downscaled and files read off the main thread; anything over the link's
 * per-file ceiling is refused before it's sent.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = NoteChatViewModel.Factory::class)
class NoteChatViewModel @AssistedInject constructor(
    @Assisted val key: NoteChatKey,
    private val sessions: MacSessions,
    private val media: NoteMedia,
    private val clock: Clock,
    private val dictation: DictationStore
) : ViewModel() {
    private val store: NotesStore? get() = sessions[key.session]?.store()
    private val chatKey = notesKey(key.project, key.chatId)
    private val drafts = sessions.live.store<NotesStore>().drafts

    // Files go on loading into the chat they were picked in after its screen closes.
    private val loads = sessions.live.scope
    private val draftKey: NoteDraftKey?
        get() = sessions[key.session]?.noteDraftKey(key.project, key.chatId)

    val dictationOwner = "note:$chatKey"
    val dictationState get() = dictation.state
    val dictationMeter get() = dictation.meter
    val needsMicrophone: Boolean get() = dictation.needsMicrophone

    private val initial = NoteChatUiState(title = key.title)

    val uiState: StateFlow<NoteChatUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::chatState) ?: flowOf(initial) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), initial)

    private fun chatState(s: MacSession) = s.store<NotesStore>().let { notes ->
        val draft = drafts.draft(s.noteDraftKey(key.project, key.chatId))
        val keepsTodos = s.store<TodosStore>().state.map { it.available }.distinctUntilChanged()
        combine(
            notes.state,
            notes.attachments.state,
            draft,
            keepsTodos
        ) { state, files, draft, todos ->
            noteChatUiState(
                key.project,
                key.chatId,
                key.title,
                state,
                files,
                draft,
                NotesClock(clock.instant(), clock.zone),
                todos
            )
        }
    }

    /** Counts as the project's notes screen too, so a reconnect replays this chat. */
    fun open() {
        val s = store ?: return
        s.screenDidOpen(key.project)
        s.chatDidOpen(key.project, key.chatId)
    }

    fun close() {
        val s = store ?: return
        s.chatDidClose(key.project, key.chatId)
        s.screenDidClose(key.project)
    }

    fun loadMore() {
        store?.loadMoreMessages(key.project, key.chatId)
    }

    suspend fun refresh() {
        store?.loadMessages(key.project, key.chatId)
        delay(REFRESH_SETTLE_MS)
    }

    fun edit(id: String, text: String) {
        store?.editNote(key.project, id, text)
    }

    fun delete(note: NoteMessage) {
        store?.deletes?.remove(key.project, note)
    }

    /** Saves [note] as a to-do of its project, and has the composer say where. It stays here too. */
    fun keepAsTodo(note: NoteMessage): Boolean {
        val mac = sessions[key.session] ?: return false
        val saved = mac.keepNoteAsTodo(key.project, note)
        editDraft { it.copy(savedTo = saved, warning = if (saved == null) TODO_OFFLINE else null) }
        return saved != null
    }

    fun undoDelete() {
        store?.deletes?.undo()
    }

    fun clearErrors() {
        store?.clearErrors(key.project, key.chatId)
    }

    // attachments under the notes

    fun attachmentBytes(hash: String): ByteArray? = store?.attachments?.data(hash)

    fun fetch(attachment: NoteAttachment) {
        store?.attachments?.fetch(key.project, attachment.hash, attachment.size)
    }

    // the composer

    fun setText(text: String) = editDraft { it.copy(text = text) }

    fun startDictation() =
        dictation.start(dictationOwner, key.session, hint = projectHint(key.project)) { words ->
            editDraft { it.copy(text = it.text.plusDictated(words)) }
        }

    fun stopDictation() = dictation.stop()

    fun cancelDictation() = dictation.cancel()

    fun resendDictation() = dictation.resend()

    fun refuseDictation() = dictation.refuse(dictationOwner)

    /** Nobody is at the field any more, so a take that's still running goes. */
    fun abandonDictation() = dictation.abandon(dictationOwner)

    fun send() {
        if (dictation.state.value.isActive(dictationOwner)) return
        val s = store ?: return
        // One note at a time: the draft remembers what the one on its way took.
        if (chatKey in s.state.value.sending) return
        val current = drafts.current(draftKey ?: return)
        if (!current.hasContent) return
        val files = current.pending.mapNotNull { item ->
            item.data?.let { NoteAttachmentDraft(item.name, item.mimeType, it) }
        }
        editDraft { it.beingSent() }
        s.addNote(key.project, key.chatId, current.text, files)
        dictation.noteSent()
    }

    /** Photos keep their pick order however their loads finish: the chips are reserved first. */
    fun addPhotos(uris: List<String>) {
        val to = draftKey ?: return
        val reserved = uris.map { drafts.reserve(to, PHOTO_NAME, PHOTO_MIME) to it }
        reserved.forEach { (id, uri) -> loads.launch { encode(to, id, uri) } }
    }

    /** A camera shot: encoded like a picked photo, its capture file dropped once read. */
    fun addCapture(uri: String) {
        val to = draftKey ?: return
        val id = drafts.reserve(to, PHOTO_NAME, PHOTO_MIME)
        loads.launch {
            encode(to, id, uri)
            media.discardCapture(uri)
        }
    }

    fun addFiles(uris: List<String>) {
        val to = draftKey ?: return
        loads.launch {
            val reserved = uris.map {
                drafts.reserve(to, media.displayName(it), media.mimeType(it)) to it
            }
            reserved.forEach { (id, uri) ->
                launch {
                    when (val read = media.readFile(uri, NoteAttachments.BYTE_LIMIT)) {
                        is NoteFileRead.Bytes -> drafts.fill(to, id, read.data, null)
                        NoteFileRead.TooLarge -> drafts.refuse(to, id)
                        NoteFileRead.Unreadable -> drafts.dropFile(to, id)
                    }
                }
            }
        }
    }

    fun drop(id: Long) {
        draftKey?.let { drafts.dropFile(it, id) }
    }

    fun dismissToast() = editDraft { it.copy(warning = null, savedTo = null) }

    private suspend fun encode(to: NoteDraftKey, id: Long, uri: String) {
        val encoded = media.encodeImage(uri)
        when {
            encoded == null -> drafts.dropFile(to, id)
            encoded.data.size > NoteAttachments.BYTE_LIMIT -> drafts.refuse(to, id)
            else -> drafts.fill(to, id, encoded.data, encoded.thumbnail)
        }
    }

    private fun editDraft(change: (NoteDraft) -> NoteDraft) {
        draftKey?.let { drafts.edit(it, change) }
    }

    @AssistedFactory
    interface Factory {
        fun create(key: NoteChatKey): NoteChatViewModel
    }

    private companion object {
        const val REFRESH_SETTLE_MS = 500L
        const val PHOTO_NAME = "photo.jpg"
        const val PHOTO_MIME = "image/jpeg"
    }
}
