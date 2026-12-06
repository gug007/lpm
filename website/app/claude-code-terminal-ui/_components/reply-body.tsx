import type { Block, Inline } from "./session-chat";

const CODE = "rounded bg-[#2c2c2c] px-[5px] py-px font-mono text-[12.5px]";

const inline = (parts: Inline[]) =>
  parts.map((part, i) =>
    typeof part === "string" ? (
      part
    ) : "code" in part ? (
      <code key={i} className={CODE}>
        {part.code}
      </code>
    ) : (
      <strong key={i} className="font-semibold">
        {part.strong}
      </strong>
    ),
  );

export function ReplyBody({ reply }: { reply: Block[] }) {
  return (
    <div className="flex flex-col gap-2 text-[14px] leading-[1.6] text-[#e5e5e5]">
      {reply.map((block, i) =>
        "p" in block ? (
          <p key={i}>{inline(block.p)}</p>
        ) : (
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5">
            {block.ul.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
