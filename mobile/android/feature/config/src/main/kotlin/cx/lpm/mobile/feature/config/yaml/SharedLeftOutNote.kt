package cx.lpm.mobile.feature.config.yaml

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SharedSetup
import cx.lpm.mobile.core.model.joinedWords
import cx.lpm.mobile.feature.config.R

/**
 * Over the shared file after someone's own setup was copied into it: which variables
 * stayed behind, never what they hold.
 */
@Composable
internal fun SharedLeftOutNote(
    leftOut: List<SharedSetup.LeftOut>,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val which = leftOut.map { (owner, names) ->
        stringResource(R.string.config_shared_left_out_of, joinedWords(names), owner)
    }
    val count = leftOut.sumOf { it.names.size }
    Row(
        modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 8.dp)
            .background(LpmTheme.colors.orange.copy(alpha = 0.14f), RoundedCornerShape(12.dp))
            .padding(start = 12.dp),
        verticalAlignment = Alignment.Top
    ) {
        Text(
            text = pluralStringResource(
                R.plurals.config_shared_left_out,
                count,
                count,
                which.joinToString("; ")
            ),
            style = LpmTheme.typography.footnote,
            modifier = Modifier.weight(1f).padding(vertical = 12.dp)
        )
        Box(
            Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable(role = Role.Button, onClick = onDismiss),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_close),
                contentDescription = stringResource(R.string.config_shared_dismiss),
                tint = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}
