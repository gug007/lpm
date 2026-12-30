package cx.lpm.mobile.feature.claudeaccount

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.claude.ClaudeOrgQuestion
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert

/**
 * Asks before an account an organization may pay for is used, over whatever is open: the
 * menu it was picked in has closed by then.
 */
@Composable
fun ClaudeOrgQuestionRoute(viewModel: ClaudeOrgQuestionViewModel = hiltViewModel()) {
    val question by viewModel.question.collectAsStateWithLifecycle()
    val shown = question ?: return
    val haptics = LocalHapticFeedback.current
    ClaudeOrgQuestionPrompt(
        question = shown,
        onConfirm = {
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            viewModel.answer(true)
        },
        onDismiss = { viewModel.answer(false) }
    )
}

@Composable
fun ClaudeOrgQuestionPrompt(
    question: ClaudeOrgQuestion,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    val account = question.account
    val (title, confirm) = when (val use = question.use) {
        is ClaudeOrgQuestion.Use.Project ->
            stringResource(R.string.claudeaccount_org_title_project, account, use.name) to
                stringResource(R.string.claudeaccount_org_confirm_project, account)

        ClaudeOrgQuestion.Use.Conversation ->
            stringResource(R.string.claudeaccount_org_title_conversation, account) to
                stringResource(R.string.claudeaccount_org_confirm_conversation, account)

        ClaudeOrgQuestion.Use.Session ->
            stringResource(R.string.claudeaccount_org_title_session, account) to
                stringResource(R.string.claudeaccount_org_confirm_project, account)
    }
    LpmAlert(
        title = title,
        message = stringResource(R.string.claudeaccount_org_message, account),
        buttons = listOf(
            AlertButton(label = confirm, onClick = onConfirm),
            AlertButton(
                label = stringResource(R.string.claudeaccount_consent_cancel),
                role = AlertRole.Cancel
            )
        ),
        onDismissRequest = onDismiss
    )
}
