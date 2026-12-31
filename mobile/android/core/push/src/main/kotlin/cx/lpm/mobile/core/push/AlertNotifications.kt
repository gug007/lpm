package cx.lpm.mobile.core.push

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.data.push.DiskNotice
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.PushAlert
import cx.lpm.mobile.core.data.push.PushChangedFile
import cx.lpm.mobile.core.data.push.PushChoices
import cx.lpm.mobile.core.data.push.PushDialog
import cx.lpm.mobile.core.data.push.PushKind
import cx.lpm.mobile.core.data.push.PushMacNotice
import cx.lpm.mobile.core.data.push.PushRecap
import cx.lpm.mobile.core.push.watch.watchExtender

/** What an alert's notification carries to be opened, answered and withdrawn later. */
internal object AlertExtras {
    const val STATUS_KEY = "statusKey"
    const val STATUS = "status"
    const val TITLE = "alert.title"
    const val BODY = "alert.body"
    const val KIND = "alert.kind"
    const val TS = "alert.ts"
    const val ACTIONS = "alert.actions"
    const val SUMMARY = "alert.summary"
    const val ANSWER = "alert.answer"
    const val FILE_PATHS = "alert.files.path"
    const val FILE_ADDED = "alert.files.added"
    const val FILE_REMOVED = "alert.files.removed"
    const val CHANGED_FILES = "alert.changedFiles"
    const val DIALOG_ID = "alert.dialog.id"
    const val DIALOG_QUESTION = "alert.dialog.question"
    const val DIALOG_DETAILS = "alert.dialog.details"
    const val DIALOG_ALLOW = "alert.dialog.allow"
    const val DIALOG_ALLOW_KEY = "alert.dialog.allowKey"
    const val DIALOG_INPUT_KEY = "alert.dialog.inputKey"
    const val DIALOG_INPUT = "alert.dialog.input"
    const val DIALOG_ALWAYS_KEY = "alert.dialog.always.key"
    const val DIALOG_ALWAYS_LABEL = "alert.dialog.always.label"
    const val CHOICES_ID = "alert.choices.id"
    const val CHOICES_QUESTION = "alert.choices.question"
    const val CHOICES_DETAILS = "alert.choices.details"
    const val CHOICE_KEYS = "alert.choices.key"
    const val CHOICE_LABELS = "alert.choices.label"
    const val CHOICE_DESCRIPTIONS = "alert.choices.description"
    const val CHOICES_INPUT_KEY = "alert.choices.inputKey"
    const val CHOICES_INPUT = "alert.choices.input"
    const val TERMINAL = "alert.terminal"

    /** Alerts share one id; the tag tells them apart. */
    const val NOTIFICATION_ID = 1
}

internal fun PushAlert.extras(): Bundle = Bundle().apply {
    putString(NotificationOpenTarget.PROJECT, project)
    putString(NotificationOpenTarget.TARGET, target)
    putString(NotificationOpenTarget.TERMINAL_ID, terminalId)
    putString(NotificationOpenTarget.AUTOMATION_ID, automationId)
    putString(NotificationOpenTarget.SERVER_ID, serverId)
    putString(AlertExtras.STATUS_KEY, statusKey)
    putString(AlertExtras.STATUS, status.ifEmpty { null })
    putString(AlertExtras.TITLE, title)
    putString(AlertExtras.BODY, body)
    putString(AlertExtras.KIND, kind.name)
    ts?.let { putLong(AlertExtras.TS, it) }
    putStringArrayList(AlertExtras.ACTIONS, ArrayList(actions.map { it.wire }))
    putString(AlertExtras.SUMMARY, summary)
    putString(AlertExtras.ANSWER, answer)
    putStringArrayList(AlertExtras.FILE_PATHS, ArrayList(files.map { it.path }))
    putIntArray(AlertExtras.FILE_ADDED, files.map { it.added }.toIntArray())
    putIntArray(AlertExtras.FILE_REMOVED, files.map { it.removed }.toIntArray())
    putInt(AlertExtras.CHANGED_FILES, changedFiles)
    dialog?.let {
        putString(AlertExtras.DIALOG_ID, it.id)
        putString(AlertExtras.DIALOG_QUESTION, it.question)
        putStringArrayList(AlertExtras.DIALOG_DETAILS, ArrayList(it.details))
        putString(AlertExtras.DIALOG_ALLOW, it.allow)
        putString(AlertExtras.DIALOG_ALLOW_KEY, it.allowKey)
        putString(AlertExtras.DIALOG_INPUT_KEY, it.inputKey)
        putString(AlertExtras.DIALOG_INPUT, it.input)
        putString(AlertExtras.DIALOG_ALWAYS_KEY, it.always?.key)
        putString(AlertExtras.DIALOG_ALWAYS_LABEL, it.always?.label)
    }
    choices?.let {
        putString(AlertExtras.CHOICES_ID, it.id)
        putString(AlertExtras.CHOICES_QUESTION, it.question)
        putStringArrayList(AlertExtras.CHOICES_DETAILS, ArrayList(it.details))
        putStringArrayList(AlertExtras.CHOICE_KEYS, ArrayList(it.choices.map { c -> c.key }))
        putStringArrayList(AlertExtras.CHOICE_LABELS, ArrayList(it.choices.map { c -> c.label }))
        putStringArrayList(
            AlertExtras.CHOICE_DESCRIPTIONS,
            ArrayList(it.choices.map { c -> c.description })
        )
        putString(AlertExtras.CHOICES_INPUT_KEY, it.inputKey)
        putString(AlertExtras.CHOICES_INPUT, it.input)
    }
    ask?.let(::putAsk)
    putString(AlertExtras.TERMINAL, terminal)
}

internal fun Bundle.toAlert(): PushAlert? = PushAlert(
    serverId = getString(NotificationOpenTarget.SERVER_ID),
    project = getString(NotificationOpenTarget.PROJECT) ?: return null,
    title = getString(AlertExtras.TITLE).orEmpty(),
    body = getString(AlertExtras.BODY).orEmpty(),
    kind = PushKind.entries.firstOrNull { it.name == getString(AlertExtras.KIND) } ?: return null,
    target = getString(NotificationOpenTarget.TARGET),
    terminalId = getString(NotificationOpenTarget.TERMINAL_ID),
    automationId = getString(NotificationOpenTarget.AUTOMATION_ID),
    statusKey = getString(AlertExtras.STATUS_KEY).orEmpty(),
    status = getString(AlertExtras.STATUS).orEmpty(),
    ts = if (containsKey(AlertExtras.TS)) getLong(AlertExtras.TS) else null,
    actions = getStringArrayList(AlertExtras.ACTIONS).orEmpty().mapNotNull(AgentAnswerAction::of),
    summary = getString(AlertExtras.SUMMARY),
    answer = getString(AlertExtras.ANSWER),
    files = changedFiles(),
    changedFiles = getInt(AlertExtras.CHANGED_FILES),
    dialog = dialog(),
    choices = choices(),
    ask = ask(),
    terminal = getString(AlertExtras.TERMINAL).orEmpty()
)

private fun Bundle.choices(): PushChoices? {
    val id = getString(AlertExtras.CHOICES_ID)?.takeIf { it.isNotEmpty() } ?: return null
    val labels = getStringArrayList(AlertExtras.CHOICE_LABELS).orEmpty()
    val descriptions = getStringArrayList(AlertExtras.CHOICE_DESCRIPTIONS).orEmpty()
    val choices = getStringArrayList(AlertExtras.CHOICE_KEYS).orEmpty().mapIndexedNotNull {
            i,
            key
        ->
        labels.getOrNull(i)?.let { PushChoices.Choice(key, it, descriptions.getOrElse(i) { "" }) }
    }
    if (choices.isEmpty()) return null
    return PushChoices(
        id = id,
        question = getString(AlertExtras.CHOICES_QUESTION).orEmpty(),
        details = getStringArrayList(AlertExtras.CHOICES_DETAILS).orEmpty(),
        choices = choices,
        inputKey = getString(AlertExtras.CHOICES_INPUT_KEY)?.takeIf { it.isNotEmpty() },
        input = getString(AlertExtras.CHOICES_INPUT).orEmpty()
    )
}

private fun Bundle.dialog(): PushDialog? {
    val id = getString(AlertExtras.DIALOG_ID)?.takeIf { it.isNotEmpty() } ?: return null
    val allowKey =
        getString(AlertExtras.DIALOG_ALLOW_KEY)?.takeIf { it.isNotEmpty() } ?: return null
    return PushDialog(
        id = id,
        question = getString(AlertExtras.DIALOG_QUESTION).orEmpty(),
        details = getStringArrayList(AlertExtras.DIALOG_DETAILS).orEmpty(),
        allow = getString(AlertExtras.DIALOG_ALLOW).orEmpty(),
        allowKey = allowKey,
        inputKey = getString(AlertExtras.DIALOG_INPUT_KEY)?.takeIf { it.isNotEmpty() },
        input = getString(AlertExtras.DIALOG_INPUT).orEmpty(),
        always = getString(AlertExtras.DIALOG_ALWAYS_KEY)?.takeIf { it.isNotEmpty() }?.let {
            PushDialog.Always(it, getString(AlertExtras.DIALOG_ALWAYS_LABEL).orEmpty())
        }
    )
}

private fun Bundle.changedFiles(): List<PushChangedFile> {
    val paths = getStringArrayList(AlertExtras.FILE_PATHS).orEmpty()
    val added = getIntArray(AlertExtras.FILE_ADDED) ?: IntArray(0)
    val removed = getIntArray(AlertExtras.FILE_REMOVED) ?: IntArray(0)
    return paths.mapIndexed { i, path ->
        PushChangedFile(path, added.getOrElse(i) { 0 }, removed.getOrElse(i) { 0 })
    }
}

/** Opens the app's launcher activity, which reads `extras` to know where to go. */
internal fun Context.openIntent(requestCode: Int, extras: Bundle): PendingIntent {
    val open = Intent(PushNotifier.ACTION_OPEN)
        .setPackage(packageName)
        .addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        )
        .putExtras(extras)
    packageManager.getLaunchIntentForPackage(packageName)?.component?.let(open::setComponent)
    return PendingIntent.getActivity(
        this,
        requestCode,
        open,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
}

/**
 * An alert as the notification shows it: on its kind's channel, the project as
 * title, `body`, and a tap that opens what it is about. The answers it offers are
 * buttons unless `answers` is false.
 */
internal fun Context.alertNotification(
    alert: PushAlert,
    tag: String,
    body: String = alert.body,
    answers: Boolean = true,
    quiet: Boolean = false
): NotificationCompat.Builder {
    val extras = alert.extras()
    val builder = NotificationCompat.Builder(
        this,
        if (quiet) QUIET_CHANNEL else alert.kind.channelId
    )
        .setSmallIcon(R.drawable.ic_stat_lpm)
        .setContentTitle(alert.title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(expandedText(alert, body)))
        .setPriority(
            when {
                quiet -> NotificationCompat.PRIORITY_LOW

                alert.kind.importance == NotificationManager.IMPORTANCE_HIGH ->
                    NotificationCompat.PRIORITY_HIGH

                else -> NotificationCompat.PRIORITY_DEFAULT
            }
        )
        .setSilent(quiet)
        .setAutoCancel(true)
        .setContentIntent(openIntent(tag.hashCode(), extras))
        .addExtras(extras)
    if (answers) {
        val actions = buildList {
            addAll(answerActions(alert, tag))
            addAll(askActions(alert, tag))
            // A finished turn that takes a reply also opens its review screen or its tab.
            if (AgentAnswerAction.Reply in alert.actions) {
                val changes = Bundle(extras).apply {
                    putString(NotificationOpenTarget.TARGET, NotificationOpenTarget.CHANGES)
                }
                add(
                    NotificationCompat.Action.Builder(
                        null,
                        getString(R.string.answer_review_changes),
                        openIntent("$tag|changes".hashCode(), changes)
                    ).build()
                )
                add(
                    NotificationCompat.Action.Builder(
                        null,
                        getString(R.string.answer_open_tab),
                        openIntent("$tag|open".hashCode(), extras)
                    ).build()
                )
            }
            // A wait can come back later, in what room the others leave.
            if (alert.kind == PushKind.Waiting && alert.statusKey.isNotEmpty()) {
                addAll(remindActions(alert, tag))
            }
        }
        actions.take(MAX_ACTIONS).forEach(builder::addAction)
        watchExtender(alert, tag)?.let(builder::extend)
    }
    return builder
}

/**
 * A limit reminder, Keep awake about to let go, news of the disk, a CI result or a tab sent
 * from the Mac, as the Mac words it; a tap opens that Mac's Usage screen, its connection page, the
 * project or the tab. A tab was asked for just now, so quiet hours don't hold it.
 */
internal fun Context.macNoticeNotification(
    notice: PushMacNotice,
    tag: String,
    quiet: Boolean
): NotificationCompat.Builder = macNotification(
    notice.serverId,
    when {
        notice.disk != null -> DiskNotice.TARGET

        notice.target != PushMacNotice.OPEN_TAB && notice.target != PushMacNotice.TELL_WHEN ->
            notice.target

        notice.terminalId != null -> "terminal"

        else -> "project"
    },
    notice.title,
    notice.body,
    when (notice.target) {
        PushMacNotice.KEEP_AWAKE -> when {
            // A mail account that stopped is sent under the switch for automation errors.
            notice.key.startsWith("mail:") -> PushKind.AutomationError.channelId

            notice.key == PushMacNotice.DISK_KEY -> DISK_CHANNEL

            else -> KEEP_AWAKE_CHANNEL
        }

        PushMacNotice.CI -> CI_CHANNEL

        PushMacNotice.TELL_WHEN -> TELL_WHEN_CHANNEL

        PushMacNotice.GENERATE, PushMacNotice.SIGNIN, PushMacNotice.SHARE,
        PushMacNotice.OPEN_TAB ->
            PushKind.Waiting.channelId

        else -> REMINDER_CHANNEL
    },
    tag,
    quiet && notice.target != PushMacNotice.OPEN_TAB,
    notice.project,
    notice.terminalId,
    notice.disk
)

/** The weekly recap as the Mac words it; a tap opens that Mac's recap on last week. */
internal fun Context.recapNotification(
    recap: PushRecap,
    tag: String,
    quiet: Boolean
): NotificationCompat.Builder = macNotification(
    recap.serverId,
    PushRecap.TARGET,
    recap.title,
    recap.body,
    PushKind.WeeklyRecap.channelId,
    tag,
    quiet
)

/** Where everything that arrives during quiet hours goes: no sound, no heads-up. */
internal const val QUIET_CHANNEL = "quiet-hours"

/** The most buttons a notification shows. */
private const val MAX_ACTIONS = 3

internal const val REMINDER_CHANNEL = "limit-reminders"

internal const val KEEP_AWAKE_CHANNEL = "keep-awake"

internal const val CI_CHANNEL = "ci-results"

internal const val DISK_CHANNEL = "disk-space"

internal const val TELL_WHEN_CHANNEL = "tell-when"

internal const val SHARES_CHANNEL = "shares"

internal const val PROMPTS_CHANNEL = "prompts"

/** A notification in the Mac's words; a tap opens `target` there, or [project]. */
internal fun Context.macNotification(
    serverId: String?,
    target: String,
    title: String,
    body: String,
    channel: String,
    tag: String,
    quiet: Boolean,
    project: String? = null,
    terminalId: String? = null,
    disk: DiskNotice? = null
): NotificationCompat.Builder {
    val extras = Bundle().apply {
        putString(NotificationOpenTarget.SERVER_ID, serverId)
        putString(NotificationOpenTarget.TARGET, target)
        disk?.let {
            putString(DiskNotice.TITLE, it.title)
            putString(DiskNotice.BODY, it.body)
        }
        project?.let { putString(NotificationOpenTarget.PROJECT, it) }
        terminalId?.let { putString(NotificationOpenTarget.TERMINAL_ID, it) }
    }
    return NotificationCompat.Builder(this, if (quiet) QUIET_CHANNEL else channel)
        .setSmallIcon(R.drawable.ic_stat_lpm)
        .setContentTitle(title)
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setSilent(quiet)
        .setAutoCancel(true)
        .setContentIntent(openIntent(tag.hashCode(), extras))
        .addExtras(extras)
}

internal fun Context.mayPostNotifications(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED
    ) {
        return false
    }
    return NotificationManagerCompat.from(this).areNotificationsEnabled()
}

/** Posts `build()` unless this app may not post notifications. */
internal fun Context.notifyIfAllowed(tag: String, id: Int, build: () -> Notification) {
    if (!mayPostNotifications()) return
    try {
        NotificationManagerCompat.from(this).notify(tag, id, build())
    } catch (e: SecurityException) {
        // The permission was revoked between the check and the post.
    }
}

internal fun appOnScreen(): Boolean =
    ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
