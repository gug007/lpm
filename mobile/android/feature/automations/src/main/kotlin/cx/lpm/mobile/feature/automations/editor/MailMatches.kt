package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationMail
import cx.lpm.mobile.core.model.AutomationMailAnswer
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.format.AutomationClock
import java.time.Instant

/**
 * Under the schedule of an automation an email starts: how many emails of the last 30
 * days its search finds, and the newest of them.
 */
@Composable
internal fun MailMatches(answer: AutomationMailAnswer) = ListRow {
    when (answer) {
        AutomationMailAnswer.Checking -> Note(stringResource(R.string.editor_mail_checking))

        is AutomationMailAnswer.Failed ->
            Note(stringResource(R.string.editor_mail_failed, answer.reason))

        is AutomationMailAnswer.Found -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val colors = LpmTheme.colors
            Note(
                headline(answer.mail),
                if (answer.mail.count == 0) colors.orange else colors.secondaryLabel
            )
            val clock = remember { AutomationClock(Instant.now()) }
            answer.mail.emails.forEach { EmailLines(it, clock) }
        }
    }
}

@Composable
private fun headline(mail: AutomationMail): String {
    val found = if (mail.count == 0) {
        stringResource(R.string.editor_mail_none)
    } else {
        pluralStringResource(R.plurals.editor_mail_matches, mail.count, mail.count)
    }
    if (mail.unchecked.isEmpty()) return found
    return stringResource(
        R.string.editor_mail_unchecked,
        found,
        mail.unchecked.joinToString(", ")
    )
}

@Composable
private fun Note(text: String, color: Color = LpmTheme.colors.secondaryLabel) =
    Text(text, style = LpmTheme.typography.footnote, color = color)

@Composable
private fun EmailLines(email: AutomationMail.Email, clock: AutomationClock) {
    Column(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(1.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                email.from.ifEmpty { stringResource(R.string.editor_mail_no_sender) },
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Note(clock.dayWord(email.at / 1000).replaceFirstChar { it.uppercase() })
        }
        Text(
            email.subject.ifEmpty { stringResource(R.string.editor_mail_no_subject) },
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
