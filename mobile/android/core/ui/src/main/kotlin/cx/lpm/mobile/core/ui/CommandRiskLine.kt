package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CommandRisk

/** Over the answers to a command that deserves a second look: why. */
@Composable
internal fun CommandRiskLine(risk: CommandRisk) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_warning),
            contentDescription = null,
            tint = LpmTheme.colors.orange,
            modifier = Modifier.size(16.dp)
        )
        Text(
            text = risk.reason,
            color = LpmTheme.colors.orange,
            style = LpmTheme.typography.footnote
        )
    }
}

/** [command] with the part that can't be undone in amber. */
@Composable
fun rememberRiskTint(command: String): AnnotatedString {
    val amber = LpmTheme.colors.orange
    return remember(command, amber) {
        buildAnnotatedString {
            append(command)
            CommandRisk.of(command)?.let {
                addStyle(SpanStyle(color = amber), it.range.first, it.range.last + 1)
            }
        }
    }
}
