import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ readOthers: vi.fn(), sizeOfOther: vi.fn() }));
vi.mock("../diskApi", () => api);

const { useDiskOthers } = await import("./diskOthers");
const bytes = () => useDiskOthers.getState().others?.map((o) => o.bytes);

beforeEach(() => {
  vi.clearAllMocks();
  useDiskOthers.setState({ machine: "", others: null, failed: false });
  api.readOthers.mockResolvedValue(["projects", "machines", "chats"].map((id) => ({ id, name: id })));
  api.sizeOfOther.mockResolvedValue(5);
});

it("stops when nobody looks, goes on with the rest and measures nothing twice", async () => {
  let answer = (_: number) => {};
  api.sizeOfOther.mockResolvedValueOnce(1).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const first = useDiskOthers.getState().measure("");
  await vi.waitFor(() => expect(bytes()).toEqual([1, undefined, undefined]));
  await vi.waitFor(() => expect(api.sizeOfOther).toHaveBeenCalledTimes(2));
  useDiskOthers.getState().stop();
  answer(2);
  await first;
  expect(bytes()).toEqual([1, undefined, undefined]);
  await useDiskOthers.getState().measure("");
  expect(bytes()).toEqual([1, 5, 5]);
  await useDiskOthers.getState().measure("");
  expect(api.sizeOfOther).toHaveBeenCalledTimes(4);
  expect(api.readOthers).toHaveBeenCalledTimes(1);
});

it("goes on past one that can't be read, and asks each computer itself", async () => {
  api.sizeOfOther.mockRejectedValueOnce(new Error("no"));
  await useDiskOthers.getState().measure("aaaaaaaa");
  expect(bytes()).toEqual([null, 5, 5]);
  await useDiskOthers.getState().measure("bbbbbbbb");
  expect(api.readOthers.mock.calls).toEqual([["aaaaaaaa"], ["bbbbbbbb"]]);
});

it("says so when it can't look", async () => {
  api.readOthers.mockRejectedValue("Command disk_others not found");
  await useDiskOthers.getState().measure("cccccccc");
  expect(useDiskOthers.getState()).toMatchObject({ others: null, failed: true });
});
