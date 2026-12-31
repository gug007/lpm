package cx.lpm.mobile.feature.settings.help

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.ProminentButtonSize
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.shareText
import cx.lpm.mobile.feature.settings.R

private const val MAKER_X_URL = "https://x.com/gurgenabagyan"
private const val MAKER_LINKEDIN_URL = "https://www.linkedin.com/in/gug007/"

private val GreenTint = checkNotNull(ActionTint.of("green"))
private val BotBubbleShape = RoundedCornerShape(4.dp, 14.dp, 14.dp, 14.dp)
private val UserBubbleShape = RoundedCornerShape(16.dp, 4.dp, 16.dp, 16.dp)
private val CardShape = RoundedCornerShape(14.dp)

@Composable
internal fun feedbackGreen(): Color = GreenTint.accent(LpmTheme.colors.isDark)

@Composable
internal fun feedbackGreenText(): Color = GreenTint.text(LpmTheme.colors.isDark)

/** lpm's mark, as the desktop's feedback chat draws it beside each reply (iOS `FeedbackMark`). */
@Composable
private fun FeedbackMark(size: Dp, modifier: Modifier = Modifier) {
    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .size(size)
            .background(LpmTheme.colors.label, RoundedCornerShape(size * 0.29f))
            .clearAndSetSemantics {}
    ) {
        Text(
            "lpm",
            style = TextStyle(fontSize = (size.value * 0.32f).sp, fontWeight = FontWeight.Bold),
            color = LpmTheme.colors.systemBackground
        )
    }
}

/** Who the chat is with, and the promise (iOS `FeedbackTeamHeader`). */
@Composable
internal fun FeedbackTeamHeader(modifier: Modifier = Modifier) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        modifier = modifier
    ) {
        Box {
            FeedbackMark(38.dp)
            Box(
                Modifier
                    .align(Alignment.BottomEnd)
                    .offset(2.dp, 2.dp)
                    .size(11.dp)
                    .background(LpmTheme.colors.systemBackground, CircleShape)
                    .padding(2.dp)
                    .background(feedbackGreen(), CircleShape)
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                stringResource(R.string.feedback_team),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = LpmTheme.colors.label
            )
            Text(
                stringResource(R.string.feedback_fixed_fast),
                style = LpmTheme.typography.footnote,
                color = feedbackGreenText()
            )
        }
    }
}

/** A message from lpm: the mark, then the words in a bubble (iOS `FeedbackBotBubble`). */
@Composable
internal fun FeedbackBotBubble(content: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        FeedbackMark(24.dp)
        Box(
            Modifier
                .weight(1f, fill = false)
                .background(LpmTheme.colors.secondarySystemBackground, BotBubbleShape)
                .padding(horizontal = 14.dp, vertical = 10.dp)
        ) { content() }
    }
}

@Composable
internal fun FeedbackBubbleText(text: String) {
    Text(text, style = LpmTheme.typography.subheadline, color = LpmTheme.colors.label)
}

@Composable
internal fun FeedbackBubbleText(text: AnnotatedString) {
    Text(text, style = LpmTheme.typography.subheadline, color = LpmTheme.colors.label)
}

/** The message as sent, on the right. */
@Composable
internal fun FeedbackUserBubble(text: String) {
    Box(
        contentAlignment = Alignment.CenterEnd,
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 40.dp)
    ) {
        Text(
            text,
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.systemBackground,
            modifier = Modifier
                .background(LpmTheme.colors.label, UserBubbleShape)
                .padding(horizontal = 14.dp, vertical = 10.dp)
        )
    }
}

/**
 * The GitHub post the message opens: where it goes, its title and what else it
 * carries, a way to pick another kind, and the button that opens it (iOS `FeedbackIssueCard`).
 */
@Composable
internal fun FeedbackIssueCard(
    kind: FeedbackKind,
    title: String,
    meta: String,
    onPick: (FeedbackKind) -> Unit,
    onSubmit: () -> Unit
) {
    val colors = LpmTheme.colors
    Column(
        Modifier
            .padding(start = 34.dp)
            .fillMaxWidth()
            .clip(CardShape)
            .background(colors.secondarySystemBackground.copy(alpha = 0.5f))
            .border(1.dp, colors.separator, CardShape)
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(
                    painterResource(
                        if (kind ==
                            FeedbackKind.Bug
                        ) {
                            DesignR.drawable.ic_adjust
                        } else {
                            DesignR.drawable.ic_forum
                        }
                    ),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    stringResource(R.string.feedback_opens_as, stringResource(kind.target)),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
            }
            Text(
                title,
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(
                stringResource(R.string.feedback_whole_message, meta),
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel
            )
        }
        Box(
            Modifier
                .fillMaxWidth()
                .height(1.dp)
                .background(colors.separator)
        )
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    stringResource(R.string.feedback_not_right),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
                SegmentedControl(
                    options = FeedbackKind.entries.map { stringResource(it.title) },
                    selectedIndex = kind.ordinal,
                    onSelect = { onPick(FeedbackKind.entries[it]) },
                    modifier = Modifier.weight(1f)
                )
            }
            ProminentButton(
                text = stringResource(kind.opens),
                icon = painterResource(DesignR.drawable.ic_open_in_new),
                enabled = title.isNotEmpty(),
                size = ProminentButtonSize.Regular,
                onClick = onSubmit,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

/** Telling a friend about lpm, and where its news is posted (iOS `FeedbackShareReply`). */
@Composable
internal fun FeedbackShareReply() {
    val context = LocalContext.current
    val message = stringResource(R.string.settings_tell_friend_message)
    val makerX = stringResource(R.string.feedback_maker_x)
    val makerLinkedIn = stringResource(R.string.feedback_maker_linkedin)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        FeedbackBubbleText(stringResource(R.string.feedback_tell_friend))
        CapsuleButton(
            text = stringResource(R.string.settings_tell_friend),
            onClick = { context.shareText("$message\n\n$TELL_FRIEND_URL") },
            leading = {
                Icon(
                    painterResource(DesignR.drawable.ic_ios_share),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
            }
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                stringResource(R.string.feedback_follow_news),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
            LinkButton(
                text = stringResource(R.string.feedback_x),
                onClick = { context.open(MAKER_X_URL) },
                textStyle = LpmTheme.typography.footnote,
                modifier = Modifier.semantics { contentDescription = makerX }
            )
            LinkButton(
                text = stringResource(R.string.feedback_linkedin),
                onClick = { context.open(MAKER_LINKEDIN_URL) },
                textStyle = LpmTheme.typography.footnote,
                modifier = Modifier.semantics { contentDescription = makerLinkedIn }
            )
        }
    }
}

/** The message box: what to write, a send button, and that nothing is posted yet. */
@Composable
internal fun FeedbackComposerBar(
    text: String,
    onText: (String) -> Unit,
    focus: FocusRequester,
    onSend: () -> Unit
) {
    val colors = LpmTheme.colors
    val empty = text.isBlank()
    val send = stringResource(R.string.feedback_send)
    Column(
        verticalArrangement = Arrangement.spacedBy(6.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp)
    ) {
        Row(
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.secondarySystemBackground, RoundedCornerShape(18.dp))
                .padding(start = 14.dp, end = 6.dp)
        ) {
            PlainTextField(
                value = text,
                onValueChange = onText,
                placeholder = stringResource(R.string.feedback_placeholder),
                minLines = 2,
                maxLines = 6,
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = 10.dp)
                    .focusRequester(focus)
            )
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .padding(bottom = 6.dp)
                    .size(32.dp)
                    .alpha(if (empty) 0.35f else 1f)
                    .background(colors.label, CircleShape)
                    .clickableNoIndication(onClick = onSend, enabled = !empty)
                    .semantics { contentDescription = send }
            ) {
                Icon(
                    painterResource(DesignR.drawable.ic_arrow_upward),
                    contentDescription = null,
                    tint = colors.systemBackground,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
        Text(
            stringResource(R.string.feedback_nothing_posted),
            style = LpmTheme.typography.caption2,
            color = colors.secondaryLabel,
            modifier = Modifier.padding(start = 4.dp)
        )
    }
}
