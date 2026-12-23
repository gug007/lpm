import { resolveCommand } from "./backend";
import { serviceCommands } from "./commands/services";
import { seedSettings } from "./commands/settings";
import { loadSeed } from "./commands/state";
import { seedTerminals } from "./commands/terminals";
import { seedTools } from "./commands/tools";
import { installIpc } from "./ipc";
import { startConfigPreview } from "./preview";
import { forgetAllPageTabs } from "../pageTabs";
import { seedFor } from "./seed";
import { connectTour } from "./tour/bridge";
import { setInitialProject } from "./tour/done";
import { drawWindowButtons } from "./window-buttons";

window.__LPM_INLINE_PAGES__ = true;

const { seed, omit, selected, working, preview } = seedFor(new URLSearchParams(window.location.search));
// Every demo on the site shares its storage, and each starts from its own seed.
forgetAllPageTabs();
loadSeed(seed, omit, working);
seedSettings(selected);
setInitialProject(selected);
seedTerminals();
seedTools(!!selected);
installIpc(resolveCommand);
if (working) serviceCommands.start_project({ name: working });
if (preview) startConfigPreview();
else connectTour();
drawWindowButtons();
