package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SignInRequest
import cx.lpm.mobile.feature.mac.R

/**
 * Why the agent asks, in its words, and the page it means to open, so one can be checked
 * against the other. Neither shows when the agent gave nothing beyond the site itself
 * (iOS `SignInReasonBox`).
 */
@Composable
internal fun SignInReasonBox(request: SignInRequest) {
    if (request.reason.isEmpty() && request.page.isEmpty()) return
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val lead = when {
        request.page.isEmpty() -> stringResource(R.string.signin_reason_by, request.who)
        request.reason.isEmpty() -> stringResource(R.string.signin_to_open)
        else -> stringResource(R.string.signin_reason_by_to_open, request.who)
    }
    Column(
        Modifier
            .fillMaxWidth()
            .background(colors.secondarySystemBackground, RoundedCornerShape(12.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        if (request.reason.isNotEmpty()) {
            Text(
                stringResource(R.string.signin_reason_quote, request.reason),
                style = type.body,
                color = colors.label
            )
        }
        Text(
            buildAnnotatedString {
                append(lead)
                if (request.page.isNotEmpty()) {
                    append(" ")
                    withStyle(SpanStyle(color = colors.label)) { append(request.page) }
                }
            },
            style = type.footnote,
            color = colors.secondaryLabel
        )
    }
}
