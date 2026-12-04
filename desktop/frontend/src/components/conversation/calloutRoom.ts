import { createContext } from "react";

// Whether the agent's words have the column's margin to their left for a
// callout's icon to hang in: not inside a finished turn's work, whose line
// runs down there.
export const CalloutRoomContext = createContext(true);
