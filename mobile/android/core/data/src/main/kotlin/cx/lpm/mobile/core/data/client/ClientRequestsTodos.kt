package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.protocol.Wire

// To-dos: the Mac's list, and writing, ticking, ordering, deleting and running one.

fun LpmClient.requestTodos() = send(Wire.todos())

fun LpmClient.todoAdd(project: String, text: String) = send(Wire.todoAdd(project, text))

fun LpmClient.todoUpdate(id: String, status: String) = send(Wire.todoUpdate(id, status))

fun LpmClient.todoMove(id: String, before: String?, after: String?) =
    send(Wire.todoMove(id, before, after))

fun LpmClient.todoRemove(id: String) = send(Wire.todoRemove(id))

fun LpmClient.todoRun(id: String, agent: String, place: String) =
    send(Wire.todoRun(id, agent, place))
