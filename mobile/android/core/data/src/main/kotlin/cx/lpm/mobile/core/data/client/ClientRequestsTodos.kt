package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.NoteAttachment
import cx.lpm.mobile.core.protocol.Wire

// To-dos: the Mac's list, and writing, ticking, ordering, deleting and running one.

fun LpmClient.requestTodos() = send(Wire.todos())

fun LpmClient.todoAdd(
    project: String,
    text: String,
    nextOn: String?,
    pictures: List<NoteAttachment> = emptyList()
) = send(Wire.todoAdd(project, text, nextOn = nextOn, pictures = pictures))

fun LpmClient.todoUpdate(
    id: String,
    status: String? = null,
    nextOn: String? = null,
    project: String? = null
) = send(Wire.todoUpdate(id, status, nextOn, project))

fun LpmClient.todoMove(id: String, before: String?, after: String?) =
    send(Wire.todoMove(id, before, after))

fun LpmClient.todoRemove(id: String) = send(Wire.todoRemove(id))

fun LpmClient.todoResult(id: String) = send(Wire.todoResult(id))

fun LpmClient.todoRun(id: String, agent: String, place: String) =
    send(Wire.todoRun(id, agent, place))

fun LpmClient.todoRunInTab(id: String, agent: String, tab: String) =
    send(Wire.todoRunInTab(id, agent, tab))

fun LpmClient.todoRunOpenTab(id: String, tab: String, send: Boolean) =
    send(Wire.todoRunOpenTab(id, tab, send))
