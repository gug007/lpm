import { createFlagStore } from "../../store/flagStore";

// The terminals a message is on its way into: typed, but its Enter may still have
// to be taken.
const delivering = createFlagStore();

export const noteDelivering = delivering.set;
export const useDelivering = delivering.useFlag;
export const deliveryRunning = delivering.isOn;
