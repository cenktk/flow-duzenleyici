// Only literal enums, booleans and numeric versions cross the clipboard boundary.
// Do not serialize error strings, account or model objects, paths or prompts.
export function diagnosticText(version: string, health: any, flow: any) {
  const numeric = (v: unknown) => typeof v === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v : "unknown";
  const pick = (v: unknown, values: string[]) => values.find(x => x === v) ?? "unknown";
  const yes = (v: unknown) => v == null ? "unknown" : v === true ? "yes" : "no";
  const detected = (key: string) => health && key in health ? yes(!!health[key]) : "unknown";
  const folder = !flow?.downloads ? "unknown" : flow.downloads.invalid ? "unavailable"
    : flow.downloads.custom ? "custom" : "system";
  return [
    "Craft Flow " + numeric(version),
    "OS " + pick(health?.platform, ["darwin","win32","linux"]) + " " + pick(health?.arch, ["arm64","x64"]),
    "Node " + numeric(health?.nodeVersion) + " / Pillow supported " + yes(health?.pillowSupported),
    "FFmpeg " + detected("ffmpegPath") + " / FFprobe " + detected("ffprobePath") + " / render browser " + detected("chromePath"),
    "Flow adapter " + pick(flow?.support, ["ready","chrome","permission","unavailable","missing"]),
    "Connected " + yes(flow?.connected) + " / account check required " + yes(flow?.accountRequired),
    "Downloads " + folder + " / last import issue " + pick(flow?.issue, ["folder","timeout","none"]),
    "Recovery " + pick(flow?.recovery, ["tracking","review","other-project","expired","uncertain","none"]),
  ].join("\n");
}
