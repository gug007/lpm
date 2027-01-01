package cx.lpm.mobile.core.demo

/**
 * Demo handlers for the Notes notebook: chats, pinning, paged notes, posting, editing,
 * deleting, search, and attachment bytes. Everything is mutable fixture state, so a note
 * written in Demo Mode is there when the chat is reopened, and the seeded thread is long
 * enough that paging and a short final page both happen.
 *
 * Notes have no change push on a real Mac either (screens refetch), so nothing here
 * pushes. A duplicate reads and writes its original's notebook, as on a Mac.
 */
internal fun DemoServer.registerNotesHandlers() {
    seedNotesFixtures()

    register("notesChats") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        pushAfter(0.4) {
            ensureNotebook(notebook)
            mapOf(
                "t" to "notesChats",
                "project" to project,
                "ok" to true,
                "chats" to sortedChats(notebook).map(::noteChatDict)
            )
        }
    }

    register("notesCreateChat") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val title = (o.string("title") ?: "").trimmingWhitespacesAndNewlines()
        pushAfter(0.4) {
            if (title.isEmpty()) {
                return@pushAfter mapOf(
                    "t" to "notesCreateChat",
                    "project" to project,
                    "ok" to false,
                    "error" to "Give this chat a name."
                )
            }
            ensureNotebook(notebook)
            val chat = newChat(notebook, title)
            mapOf(
                "t" to "notesCreateChat",
                "project" to project,
                "ok" to true,
                "chat" to noteChatDict(chat)
            )
        }
    }

    register("notesRenameChat") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val chatId = o.string("chatId") ?: return@register
        val title = (o.string("title") ?: "").trimmingWhitespacesAndNewlines()
        pushAfter(0.35) {
            val reply = mutableMapOf<String, Any?>(
                "t" to "notesRenameChat",
                "project" to project,
                "chatId" to chatId
            )
            val chat = world.noteChats[notebook]?.firstOrNull { it.id == chatId }
            if (chat == null) {
                reply["ok"] = false
                reply["error"] = "That chat is no longer on your Mac."
                return@pushAfter reply
            }
            if (title.isNotEmpty()) chat.title = title
            reply["ok"] = true
            reply
        }
    }

    register("notesPinChat") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val chatId = o.string("chatId") ?: return@register
        val pinned = o.bool("pinned") ?: false
        pushAfter(0.35) {
            val reply = mutableMapOf<String, Any?>(
                "t" to "notesPinChat",
                "project" to project,
                "chatId" to chatId,
                "pinned" to pinned
            )
            val chat = world.noteChats[notebook]?.firstOrNull { it.id == chatId }
            if (chat == null) {
                reply["ok"] = false
                reply["error"] = "That chat is no longer on your Mac."
                return@pushAfter reply
            }
            chat.pinned = pinned
            reply["ok"] = true
            reply
        }
    }

    register("notesDeleteChat") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val chatId = o.string("chatId") ?: return@register
        pushAfter(0.4) {
            world.noteChats[notebook]?.removeAll { it.id == chatId }
            world.noteMessages[notebook]?.removeAll { it.chatId == chatId }
            sweepNoteBlobs()
            mapOf("t" to "notesDeleteChat", "project" to project, "chatId" to chatId, "ok" to true)
        }
    }

    register("notesMessages") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val chatId = o.string("chatId") ?: return@register
        val limit = o["limit"].numberValue()?.toInt() ?: 50
        val beforeId = o.string("beforeId") ?: ""
        pushAfter(if (beforeId.isEmpty()) 0.35 else 0.5) {
            val page = notePage(notebook, chatId, limit, beforeId)
            mapOf(
                "t" to "notesMessages",
                "project" to project,
                "chatId" to chatId,
                "beforeId" to beforeId,
                "ok" to true,
                "messages" to page.map(::noteDict)
            )
        }
    }

    register("notesAddMessage") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val chatId = o.string("chatId") ?: return@register
        val text = o.string("text") ?: ""
        val drafts = o.dicts("attachments") ?: emptyList()
        pushAfter(if (drafts.isEmpty()) 0.5 else 0.9) {
            val reply = mutableMapOf<String, Any?>(
                "t" to "notesAddMessage",
                "project" to project,
                "chatId" to chatId
            )
            when (val result = addNote(notebook, chatId, text, drafts)) {
                is AddNoteResult.Success -> {
                    reply["ok"] = true
                    reply["message"] = noteDict(result.note)
                }

                is AddNoteResult.Failure -> {
                    reply["ok"] = false
                    reply["error"] = result.message
                }
            }
            reply
        }
    }

    registerNoteEditHandlers()
}

private fun DemoServer.registerNoteEditHandlers() {
    register("notesEditMessage") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val id = o.string("id") ?: return@register
        val text = o.string("text") ?: ""
        pushAfter(0.4) {
            val reply = mutableMapOf<String, Any?>(
                "t" to "notesEditMessage",
                "project" to project,
                "id" to id
            )
            val note = world.noteMessages[notebook]?.firstOrNull { it.id == id }
            if (note == null) {
                reply["ok"] = false
                reply["error"] = "That note is no longer on your Mac."
                return@pushAfter reply
            }
            note.text = text
            note.editedAt = nowMillis()
            reply["ok"] = true
            reply
        }
    }

    register("notesDeleteMessage") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val id = o.string("id") ?: return@register
        pushAfter(0.35) {
            world.noteMessages[notebook]?.removeAll { it.id == id }
            sweepNoteBlobs()
            mapOf("t" to "notesDeleteMessage", "project" to project, "id" to id, "ok" to true)
        }
    }

    register("notesSearch") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val query = o.string("query") ?: return@register
        val limit = o["limit"].numberValue()?.toInt() ?: 50
        pushAfter(0.35) {
            mapOf(
                "t" to "notesSearch",
                "project" to project,
                "query" to query,
                "ok" to true,
                "hits" to noteHits(notebook, query, limit)
            )
        }
    }

    register("notesMentions") { o ->
        val project = o.string("project") ?: return@register
        val query = o.string("query").orEmpty()
        val limit = o["limit"].numberValue()?.toInt() ?: 20
        pushAfter(
            0.2,
            mapOf(
                "t" to "notesMentions",
                "project" to project,
                "query" to query,
                "reqId" to (o["reqId"] ?: ""),
                "ok" to true,
                "notes" to mentionNotes(world.originalName(project), query, limit)
            )
        )
    }

    register("notesSearchOthers") { o ->
        val project = o.string("project") ?: return@register
        val notebook = world.originalName(project)
        val query = o.string("query") ?: return@register
        val limit = o["limit"].numberValue()?.toInt() ?: 50
        pushAfter(0.45) {
            val hits = world.noteChats.keys
                .filter { it != notebook }
                .flatMap { other ->
                    noteHits(other, query, limit).map { it + ("project" to other) }
                }
                .sortedByDescending { it["ts"] as Long }
            mapOf(
                "t" to "notesSearchOthers",
                "project" to project,
                "query" to query,
                "ok" to true,
                "hits" to hits.take(maxOf(limit, 1))
            )
        }
    }

    register("notesAttachment") { o ->
        val project = o.string("project") ?: return@register
        val hash = o.string("hash") ?: return@register
        pushAfter(0.5) {
            val reply = mutableMapOf<String, Any?>(
                "t" to "notesAttachment",
                "project" to project,
                "hash" to hash
            )
            val data = world.noteBlobs[hash]
            if (data == null) {
                reply["ok"] = false
                reply["error"] = "That attachment is no longer on your Mac."
                return@pushAfter reply
            }
            reply["ok"] = true
            reply["data"] = data
            reply
        }
    }
}

// wire builders

private fun noteChatDict(chat: DemoWorld.NoteChatRec): Dict = mapOf(
    "id" to chat.id,
    "title" to chat.title,
    "createdAt" to chat.createdAt,
    "updatedAt" to chat.updatedAt,
    "pinned" to chat.pinned
)

private fun noteDict(note: DemoWorld.NoteRec): Dict {
    val o = mutableMapOf<String, Any?>(
        "id" to note.id,
        "chatId" to note.chatId,
        "ts" to note.ts,
        "text" to note.text
    )
    note.editedAt?.let { o["editedAt"] = it }
    if (note.attachments.isNotEmpty()) {
        o["attachments"] = note.attachments.map {
            mapOf(
                "hash" to it.hash,
                "name" to it.name,
                "size" to it.size,
                "mimeType" to it.mimeType
            )
        }
    }
    return o
}
