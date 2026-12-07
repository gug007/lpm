package cx.lpm.mobile.core.push

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.edit
import androidx.core.net.toUri
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.notificationPrefs
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.AgentReminders
import cx.lpm.mobile.core.data.push.LiveStatus
import cx.lpm.mobile.core.data.push.PendingReminder
import cx.lpm.mobile.core.data.push.PendingReminders
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushClear
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.push.RemindLater
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.Project
import dagger.hilt.android.qualifiers.ApplicationContext
import java.time.LocalTime
import java.time.ZonedDateTime
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/**
 * The reminders "Remind me later" sets: an inexact alarm that brings a wait back as
 * the notification it was, buttons and all, at the time picked. What's pending is
 * kept beside the alarms, so a reminder the app learns is over — from the Mac's
 * statuses or a withdrawal push — is cancelled before it can nag.
 */
@Singleton
class DefaultAgentReminders @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val session: MacSession,
    private val prefs: AppPreferences
) : AgentReminders {
    private val store = context.getSharedPreferences(STORE, Context.MODE_PRIVATE)
    private val alarms = context.getSystemService(AlarmManager::class.java)

    // Demo Mode's reminders, kept only to say they're set: the sample Mac's waits
    // never come back as notifications.
    private val inMemory = mutableMapOf<String, PendingReminder>()

    // The alarms set, decoded once from where they're kept for after a restart.
    private val stored: MutableMap<String, PendingReminder> =
        store.all.mapNotNull { (id, value) -> (value as? String)?.let { decode(id, it) } }
            .associateBy { it.id }
            .toMutableMap()
    private val mutableDue = MutableStateFlow(
        pending().filter { it.at > System.currentTimeMillis() }.associate { it.id to it.at }
    )
    override val due: StateFlow<Map<String, Long>> = mutableDue.asStateFlow()

    override fun id(read: AgentDialogRead): String =
        RemindLater.id(session.state.value.activeRecord?.serverId, read.project, read.key)

    override fun offers(project: String): Boolean {
        val live = session.store<ProjectsStore>().state.value.project(project)
        return allows(project, live?.parentName?.takeIf { live.isDuplicate })
    }

    override suspend fun remind(
        read: AgentDialogRead,
        question: String,
        choice: RemindLater
    ): Long? {
        val state = session.state.value
        val serverId = state.activeRecord?.serverId
        val at = choice.at(ZonedDateTime.now()).toInstant().toEpochMilli()
        val id = RemindLater.id(serverId, read.project, read.key)
        if (state.demoMode) {
            inMemory[id] = PendingReminder(id, read.project, read.key, WAITING, read.ts, null, at)
            mutableDue.update { it + (id to at) }
            return at
        }
        if (!context.mayPostNotifications()) return null
        val project = session.store<ProjectsStore>().state.value.project(read.project)
        val tab = session.store<TerminalsStore>().state.value.terminals[read.project]
            ?.firstOrNull { it.id == read.terminalId }?.label.orEmpty()
        val said = question.ifEmpty { "Agent is waiting for you" }
        val alert = PushAlert(
            serverId = serverId,
            project = read.project,
            title = project?.label?.ifEmpty { null } ?: read.project,
            body = if (tab.isEmpty()) said else "$tab — $said",
            kind = PushKind.Waiting,
            target = "terminal",
            terminalId = read.terminalId,
            automationId = null,
            statusKey = read.key,
            status = WAITING,
            ts = read.ts
        )
        schedule(alert, "${serverId.orEmpty()}|${read.project}|${read.key}", at)
        return at
    }

    /** A notification's own button: the notification goes, and comes back at the time picked. */
    internal fun snooze(alert: PushAlert, tag: String, choice: RemindLater) {
        NotificationManagerCompat.from(context).cancel(tag, AlertExtras.NOTIFICATION_ID)
        if (!allows(alert.project, null)) return
        schedule(alert, tag, choice.at(ZonedDateTime.now()).toInstant().toEpochMilli())
    }

    /** A reminder's time came: show it, unless its wait is over or no longer heard about. */
    internal fun fire(id: String, alert: PushAlert, tag: String) {
        forget(id)
        val projects = session.store<ProjectsStore>().state.value
        val live = projects.project(alert.project)
        if (live != null && session.showsLive(alert.serverId)) {
            val reminder = PendingReminder(
                id,
                alert.project,
                alert.statusKey,
                alert.status,
                alert.ts,
                alert.serverId,
                0
            )
            val over = PendingReminders.stale(
                listOf(reminder),
                liveStatuses(listOf(live)),
                session.state.value.activeRecord?.serverId
            )
            if (over.isNotEmpty()) return
        }
        if (!allows(alert.project, live?.parentName?.takeIf { it.isNotEmpty() })) return
        val quiet = prefs.notificationPrefs.quiet.quiets(alert.status, LocalTime.now())
        context.notifyIfAllowed(tag, AlertExtras.NOTIFICATION_ID) {
            context.alertNotification(alert, tag, quiet = quiet).build()
        }
    }

    /** Cancel the reminders the active Mac's statuses show are over. */
    fun reconcile(projects: List<Project>, activeServerId: String?) {
        val reminders = pending() + inMemory.values
        if (reminders.isEmpty()) return
        PendingReminders.stale(reminders, liveStatuses(projects), activeServerId).forEach(::cancel)
    }

    /** Cancel the reminders a withdrawal push names. */
    fun withdraw(clear: PushClear) {
        PendingReminders.cleared(pending(), clear).forEach(::cancel)
    }

    private fun schedule(alert: PushAlert, tag: String, at: Long) {
        val id = RemindLater.id(alert.serverId, alert.project, alert.statusKey)
        val fire = fireIntent(id)
            .putExtras(alert.extras())
            .putExtra(ReminderReceiver.TAG, tag)
            .putExtra(ReminderReceiver.ID, id)
        val pending = PendingIntent.getBroadcast(
            context,
            0,
            fire,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        // Inexact, so it needs no permission: a reminder may come a few minutes late.
        alarms?.set(AlarmManager.RTC_WAKEUP, at, pending)
        val reminder = PendingReminder(
            id,
            alert.project,
            alert.statusKey,
            alert.status,
            alert.ts,
            alert.serverId,
            at
        )
        stored[id] = reminder
        store.edit { putString(id, encode(reminder)) }
        mutableDue.update { it + (id to at) }
    }

    private fun fireIntent(id: String): Intent = Intent(
        context,
        ReminderReceiver::class.java
    ).setAction(ReminderReceiver.FIRE).setData(uri(id))

    private fun cancel(id: String) {
        PendingIntent.getBroadcast(
            context,
            0,
            fireIntent(id),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE
        )?.let {
            alarms?.cancel(it)
            it.cancel()
        }
        forget(id)
    }

    private fun forget(id: String) {
        inMemory.remove(id)
        stored.remove(id)
        store.edit { remove(id) }
        mutableDue.update { it - id }
    }

    private fun allows(project: String, parent: String?): Boolean =
        prefs.isLoaded && prefs.notificationPrefs.hearsWaiting(project, parent)

    private fun pending(): List<PendingReminder> = stored.values.toList()

    private fun liveStatuses(projects: List<Project>): Map<String, Map<String, LiveStatus>> =
        projects.associate { p ->
            p.name to p.statusEntries.groupBy { it.key }
                .mapValues { (_, entries) ->
                    entries.first().let { LiveStatus(it.value, it.timestamp) }
                }
        }

    private fun uri(id: String): Uri = ("lpm-remind:" + Uri.encode(id)).toUri()

    private fun encode(r: PendingReminder): String = buildJsonObject {
        put("project", r.project)
        put("statusKey", r.statusKey)
        put("status", r.status)
        r.ts?.let { put("ts", it) }
        r.serverId?.let { put("serverId", it) }
        put("at", r.at)
    }.toString()

    private fun decode(id: String, json: String): PendingReminder? {
        val o = try {
            Json.parseToJsonElement(json) as? JsonObject
        } catch (e: SerializationException) {
            null
        } ?: return null
        val text = { key: String -> o[key]?.jsonPrimitive?.takeIf { it.isString }?.content }
        return PendingReminder(
            id = id,
            project = text("project") ?: return null,
            statusKey = text("statusKey") ?: return null,
            status = text("status").orEmpty(),
            ts = o["ts"]?.jsonPrimitive?.longOrNull,
            serverId = text("serverId"),
            at = o["at"]?.jsonPrimitive?.longOrNull ?: 0
        )
    }

    private companion object {
        const val STORE = "lpm.reminders"
        const val WAITING = "Waiting"
    }
}
