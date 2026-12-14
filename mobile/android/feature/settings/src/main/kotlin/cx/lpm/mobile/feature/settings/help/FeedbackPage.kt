package cx.lpm.mobile.feature.settings.help

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.LocalMachineNoun
import cx.lpm.mobile.feature.settings.R

/**
 * The desktop's Send feedback, on the phone (iOS `FeedbackSheet`): a chat with the lpm
 * team. The message is written first; lpm then says what it reads as (a kind that
 * follows the text until one is picked) and shows the filled-in GitHub issue or
 * discussion it opens, which says which versions it's about.
 */
@Composable
fun FeedbackPage(
    macVersion: String?,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: HelpViewModel = hiltViewModel()
) {
    val demo by viewModel.demo.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var text by rememberSaveable { mutableStateOf("") }
    var picked by rememberSaveable { mutableStateOf<FeedbackKind?>(null) }
    var sent by rememberSaveable { mutableStateOf(false) }
    var opened by rememberSaveable { mutableStateOf(false) }
    val guessed = remember(text) { FeedbackDraft.guessKind(text) }
    val kind = picked ?: guessed ?: FeedbackKind.Suggestion
    val title = remember(text) { FeedbackDraft.title(text) }
    val meta = viewModel.meta(macVersion, demo, LocalMachineNoun.current)
    val focus = remember { FocusRequester() }
    val scroll = rememberScrollState()
    LaunchedEffect(sent) { if (!sent) focus.requestFocus() }
    LaunchedEffect(sent, opened) {
        withFrameNanos {}
        scroll.animateScrollTo(scroll.maxValue)
    }
    val startOver = {
        text = ""
        picked = null
        sent = false
        opened = false
    }
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
            .imePadding()
    ) {
        LpmTopBar(
            title = stringResource(R.string.settings_send_feedback),
            windowInsets = WindowInsets(0),
            modifier = Modifier.padding(top = 16.dp),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.settings_back),
                    onClick = onBack
                )
            },
            trailing = if (sent || text.isNotEmpty()) {
                {
                    GlassCapsuleButton(
                        stringResource(R.string.feedback_start_over),
                        onClick = startOver
                    )
                }
            } else {
                null
            }
        )
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(scroll)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            FeedbackTeamHeader(Modifier.padding(bottom = 4.dp))
            FeedbackBotBubble {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    FeedbackBubbleText(stringResource(R.string.feedback_greeting))
                    LinkButton(
                        text = stringResource(R.string.settings_video_guides),
                        icon = painterResource(DesignR.drawable.ic_play_circle),
                        onClick = { context.open(LESSONS_URL) }
                    )
                }
            }
            if (sent) {
                FeedbackUserBubble(text.trim())
                FeedbackBotBubble { FeedbackBubbleText(replyLine(kind, guessed = picked == null)) }
                FeedbackIssueCard(
                    kind = kind,
                    title = title,
                    meta = meta,
                    onPick = {
                        picked = it
                        opened = false
                    },
                    onSubmit = {
                        context.open(FeedbackDraft.url(kind, title, "${text.trim()}\n\n---\n$meta"))
                        opened = true
                    }
                )
                FeedbackBotBubble { FeedbackShareReply() }
                if (opened) {
                    FeedbackBotBubble {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                painterResource(DesignR.drawable.ic_check),
                                contentDescription = null,
                                tint = feedbackGreen(),
                                modifier = Modifier.size(16.dp)
                            )
                            FeedbackBubbleText(stringResource(R.string.feedback_opened))
                        }
                    }
                }
            }
        }
        if (sent) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .background(LpmTheme.colors.secondarySystemBackground)
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                CapsuleButton(
                    text = stringResource(R.string.feedback_edit_message),
                    onClick = {
                        sent = false
                        opened = false
                    },
                    leading = {
                        Icon(
                            painterResource(DesignR.drawable.ic_edit),
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                )
                Text(
                    stringResource(kind.hint),
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.secondaryLabel,
                    textAlign = TextAlign.End,
                    modifier = Modifier.weight(1f)
                )
            }
        } else {
            FeedbackComposerBar(
                text = text,
                onText = { text = it },
                focus = focus,
                onSend = { if (text.isNotBlank()) sent = true }
            )
        }
    }
}

@Composable
private fun replyLine(kind: FeedbackKind, guessed: Boolean): AnnotatedString {
    val name = stringResource(if (guessed) kind.guessedName else kind.pickedName)
    val reply = stringResource(kind.reply)
    val promise = stringResource(R.string.feedback_bug_promise)
    val green = feedbackGreenText()
    return buildAnnotatedString {
        append(name)
        append(" ")
        if (kind == FeedbackKind.Bug) {
            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold, color = green)) {
                append(promise)
            }
            append(" ")
        }
        append(reply)
    }
}

private val FeedbackKind.guessedName: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug_guessed
        FeedbackKind.Suggestion -> R.string.feedback_idea_guessed
        FeedbackKind.Question -> R.string.feedback_question_guessed
    }

private val FeedbackKind.pickedName: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug_picked
        FeedbackKind.Suggestion -> R.string.feedback_idea_picked
        FeedbackKind.Question -> R.string.feedback_question_picked
    }

private val FeedbackKind.reply: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug_reply
        FeedbackKind.Suggestion -> R.string.feedback_idea_reply
        FeedbackKind.Question -> R.string.feedback_question_reply
    }

internal val FeedbackKind.title: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug
        FeedbackKind.Suggestion -> R.string.feedback_idea
        FeedbackKind.Question -> R.string.feedback_question
    }

internal val FeedbackKind.opens: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_open_issue
        FeedbackKind.Suggestion, FeedbackKind.Question -> R.string.feedback_start_discussion
    }

internal val FeedbackKind.target: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug_target
        FeedbackKind.Suggestion -> R.string.feedback_idea_target
        FeedbackKind.Question -> R.string.feedback_question_target
    }

private val FeedbackKind.hint: Int
    get() = when (this) {
        FeedbackKind.Bug -> R.string.feedback_bug_hint
        FeedbackKind.Suggestion -> R.string.feedback_idea_hint
        FeedbackKind.Question -> R.string.feedback_question_hint
    }
