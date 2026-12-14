import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { APP_SEARCH_NAME } from "@/lib/app-facts";
import { OG_FONTS } from "@/lib/og-fonts";
import { OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-template";

export const alt = `${APP_SEARCH_NAME}: run AI coding agents in parallel, next to your dev servers.`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const asset = async (path: string, type: string) =>
  `data:${type};base64,${await readFile(join(process.cwd(), "public", path), "base64")}`;

const [icon, app] = await Promise.all([
  asset("icon.png", "image/png"),
  asset("screenshots/lpm-agents.jpg", "image/jpeg"),
]);

// public/screenshots/lpm-agents.jpg is 2080 × 1238.
const APP_WIDTH = 1000;
const APP_HEIGHT = Math.round((APP_WIDTH * 1238) / 2080);

// Light, so it stands out in dark feeds. X lays the page title over the
// bottom-left of the image, so only the app sits down there.
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: "linear-gradient(180deg, #ffffff 0%, #f1f1f0 100%)",
        color: "#0a0a0a",
        fontFamily: "Geist",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 54,
          left: 0,
          width: OG_SIZE.width,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontSize: 28,
            fontWeight: 700,
            letterSpacing: -0.5,
          }}
        >
          <img
            src={icon}
            width={44}
            height={44}
            alt=""
            style={{
              borderRadius: 10,
              boxShadow: "0 0 0 1px rgba(0,0,0,0.1)",
            }}
          />
          lpm
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            marginTop: 22,
            fontSize: 54,
            fontWeight: 700,
            lineHeight: 1.03,
            letterSpacing: -1.9,
          }}
        >
          <div>Run AI coding agents in parallel,</div>
          <div>next to your dev servers.</div>
        </div>
        <div style={{ marginTop: 14, fontSize: 21, color: "#6b6b6b" }}>
          Free and open source · Mac, Windows, Linux
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: (OG_SIZE.width - APP_WIDTH) / 2,
          top: 316,
          display: "flex",
          borderRadius: 18,
          overflow: "hidden",
          boxShadow:
            "0 0 0 1px rgba(0,0,0,0.12), 0 -6px 60px rgba(0,0,0,0.18)",
        }}
      >
        <img src={app} width={APP_WIDTH} height={APP_HEIGHT} alt="" />
      </div>
    </div>,
    { ...OG_SIZE, fonts: OG_FONTS },
  );
}
