import { createContext, useContext } from "react";

// Inside a run of steps in the compact chat: fold rows draw as plain lines,
// not as rows of a card. Cards of their own (subagents, plans) stay as they are.
export const StepLineContext = createContext(false);

export const useStepLine = () => useContext(StepLineContext);
