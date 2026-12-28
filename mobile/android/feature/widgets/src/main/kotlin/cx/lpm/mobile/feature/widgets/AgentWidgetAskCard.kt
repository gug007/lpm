package cx.lpm.mobile.feature.widgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionSendBroadcast
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontFamily
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import cx.lpm.mobile.core.model.AgentAskDetails
import cx.lpm.mobile.core.model.AgentWidgetAnswer
import cx.lpm.mobile.core.model.AgentWidgetAsk
import cx.lpm.mobile.core.model.AgentWidgetItem

/**
 * What an agent asks, with its answers as buttons (iOS `AgentWidgetAskCard`): the app's
 * question card on the widget's dark ground. A permission prompt's Deny and Allow stand
 * side by side, as in its notification, its "Don't ask again" under them.
 */
@Composable
internal fun AgentWidgetAskCard(
    item: AgentWidgetItem,
    ask: AgentWidgetAsk,
    answering: WidgetAnswering,
    fit: AgentAskFit
) {
    val context = LocalContext.current
    val sending = answering.sending?.takeIf { it.dialog == ask.id && it.macId == item.macId }
    val press = { option: AgentWidgetAsk.Option ->
        if (answering.sending == null) context.press(option, item, answering.locked) else null
    }
    val parts = listOfNotNull<@Composable () -> Unit>(
        ask.question.takeIf { it.isNotEmpty() }?.let { { Question(it) } },
        ask.details.takeIf { it.isNotEmpty() }?.let { { Details(it, fit.compact) } },
        if (ask.options.isEmpty()) null else ({ Options(ask, fit, press) }),
        ask.error?.let { { Failure(it) } },
        if (sending != null) {
            { Sending() }
        } else {
            ask.chatWords(context, fit.options)?.let { { OpenChat(it, open(context, item)) } }
        }
    )
    Column(
        GlanceModifier
            .fillMaxWidth()
            .background(ImageProvider(R.drawable.widget_ask_card))
            .padding(AgentAskFit.CARD_PADDING_DP.dp)
    ) {
        parts.forEachIndexed { index, part ->
            if (index > 0) Gap()
            part()
        }
    }
}

/** What only the chat does: the answers left out here, or one in words. */
private fun AgentWidgetAsk.chatWords(context: Context, shown: Int): String? = when {
    options.isEmpty() -> context.getString(R.string.widget_ask_open)
    !isPermission && options.size > shown -> context.getString(R.string.widget_ask_more)
    written -> context.getString(R.string.widget_ask_type)
    else -> null
}

@Composable
private fun Question(text: String) = Text(
    text = text,
    maxLines = 2,
    style = TextStyle(color = Palette.label, fontSize = 14.sp, fontWeight = FontWeight.Medium)
)

@Composable
private fun Details(text: String, compact: Boolean) {
    val details = AgentAskDetails.of(text.lines())
    Column(GlanceModifier.fillMaxWidth()) {
        if (details.about.isNotEmpty()) {
            Text(
                text = details.about.joinToString("\n"),
                maxLines = AgentAskFit.aboutLines(compact, details),
                style = TextStyle(
                    color = Palette.secondary,
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace
                )
            )
        }
        if (details.kept.isNotEmpty()) {
            Text(
                text = details.kept.joinToString("\n"),
                style = TextStyle(color = Palette.secondary, fontSize = 12.sp)
            )
        }
    }
}

@Composable
private fun Failure(text: String) =
    Text(text = text, maxLines = 2, style = TextStyle(color = Palette.red, fontSize = 12.sp))

@Composable
private fun Sending() = Text(
    text = LocalContext.current.getString(R.string.widget_ask_sending),
    modifier = GlanceModifier.fillMaxWidth(),
    style = TextStyle(color = Palette.secondary, fontSize = 13.sp)
)

@Composable
private fun OpenChat(text: String, action: Action) = Text(
    text = text,
    maxLines = 1,
    modifier = GlanceModifier.fillMaxWidth().clickable(action),
    style = TextStyle(color = Palette.blue, fontSize = 13.sp)
)

@Composable
private fun Options(
    ask: AgentWidgetAsk,
    fit: AgentAskFit,
    press: (AgentWidgetAsk.Option) -> Action?
) {
    if (ask.isPermission) {
        val (always, pair) = ask.options.partition { it.action == AgentWidgetAsk.Action.Always }
        Column(GlanceModifier.fillMaxWidth()) {
            Row(GlanceModifier.fillMaxWidth()) {
                pair.reversed().forEachIndexed { index, option ->
                    if (index > 0) Spacer(GlanceModifier.width(8.dp))
                    val allow = option.action == AgentWidgetAsk.Action.Allow
                    AnswerCapsule(
                        option.label,
                        if (allow) Color.Black else Color.White,
                        if (allow) R.drawable.widget_ask_allow else R.drawable.widget_ask_deny,
                        press(option),
                        GlanceModifier.defaultWeight()
                    )
                }
            }
            always.forEach { option ->
                Gap()
                AnswerCapsule(
                    option.label,
                    Color.White,
                    R.drawable.widget_ask_deny,
                    press(option),
                    GlanceModifier.fillMaxWidth(),
                    size = 14.sp
                )
            }
        }
    } else {
        Column(GlanceModifier.fillMaxWidth()) {
            ask.options.take(fit.options).forEachIndexed { index, option ->
                if (index > 0) Gap()
                Choice(option, fit.compact, press(option))
            }
        }
    }
}

@Composable
private fun AnswerCapsule(
    title: String,
    ink: Color,
    @DrawableRes ground: Int,
    action: Action?,
    modifier: GlanceModifier = GlanceModifier,
    size: TextUnit = 15.sp
) {
    Box(
        modifier = modifier
            .height(AgentAskFit.BUTTON_DP.dp)
            .background(ImageProvider(ground))
            .padding(horizontal = 12.dp)
            .pressing(action),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = title,
            maxLines = 1,
            style = TextStyle(
                color = ColorProvider(ink),
                fontSize = size,
                fontWeight = FontWeight.Medium
            )
        )
    }
}

@Composable
private fun Choice(option: AgentWidgetAsk.Option, compact: Boolean, action: Action?) {
    val said = LocalContext.current.getString(R.string.widget_ask_option, option.key, option.label)
    val height = if (compact) AgentAskFit.COMPACT_OPTION_DP else AgentAskFit.OPTION_DP
    Row(
        modifier = GlanceModifier
            .fillMaxWidth()
            .height(height.dp)
            .background(ImageProvider(R.drawable.widget_ask_option))
            .padding(horizontal = 10.dp)
            .semantics { contentDescription = said }
            .pressing(action),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = GlanceModifier
                .size(22.dp)
                .background(ImageProvider(R.drawable.widget_ask_number)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = option.key,
                style = TextStyle(
                    color = Palette.orange,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            )
        }
        Spacer(GlanceModifier.width(10.dp))
        Text(
            text = option.label,
            maxLines = 1,
            style = TextStyle(color = Palette.label, fontSize = 14.sp)
        )
    }
}

@Composable
private fun Gap() = Spacer(GlanceModifier.height(AgentAskFit.GAP_DP.dp))

private fun GlanceModifier.pressing(action: Action?): GlanceModifier =
    if (action == null) this else clickable(action)

/** Sends the answer from behind the home screen, or opens the app to unlock it first. */
private fun Context.press(
    option: AgentWidgetAsk.Option,
    item: AgentWidgetItem,
    locked: Boolean
): Action? {
    val intent = answerIntent(option, item, locked) ?: return null
    return if (locked) actionStartActivity(intent) else actionSendBroadcast(intent)
}

internal fun Context.answerIntent(
    option: AgentWidgetAsk.Option,
    item: AgentWidgetItem,
    locked: Boolean
): Intent? {
    val answer = AgentWidgetAnswer.of(option, item) ?: return null
    val intent =
        if (locked) openIntent(this, item) else Intent(this, AgentAnswerReceiver::class.java)
    // Each option's own address: two intents that differ only in their extras are one to
    // the system, and the last drawn would answer for both.
    intent.data = Uri.Builder()
        .scheme("lpmlink")
        .authority("answer")
        .appendQueryParameter("mac", answer.macId)
        .appendQueryParameter("terminal", answer.terminalId)
        .appendQueryParameter("dialog", answer.dialog)
        .appendQueryParameter("ts", answer.ts.toString())
        .appendQueryParameter("option", "${answer.action}:${answer.option}")
        .build()
    return WidgetAnswerExtra.put(intent, answer)
}
