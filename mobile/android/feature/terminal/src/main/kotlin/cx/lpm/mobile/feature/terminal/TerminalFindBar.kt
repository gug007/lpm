package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.FindBar
import cx.lpm.mobile.core.web.FindStep
import cx.lpm.mobile.core.web.TerminalWebController

/** The bar across the top of a terminal while Find is open. */
@Composable
internal fun TerminalFindBar(
    query: String,
    onQueryChange: (String) -> Unit,
    controller: TerminalWebController,
    onDone: () -> Unit,
    modifier: Modifier = Modifier
) {
    FindBar(
        query = query,
        onQueryChange = {
            onQueryChange(it)
            controller.find(it, FindStep.Type)
        },
        placeholder = stringResource(R.string.find_placeholder),
        index = controller.findIndex,
        count = controller.findCount,
        onStep = { forward ->
            controller.find(query, if (forward) FindStep.Next else FindStep.Prev)
        },
        onDone = onDone,
        modifier = modifier
            .padding(horizontal = 10.dp)
            .padding(top = 6.dp),
        background = Color(0xF0303033),
        buttonFill = Color.White.copy(alpha = 0.1f)
    )
}
