import { execFile } from "node:child_process";
import { promisify } from "node:util";

export async function openBrowser(url, {macChrome = false} = {}) {
  const [cmd, args] = process.platform === "darwin" ? ["/usr/bin/open", macChrome ? ["-b", "com.google.Chrome", url] : [url]]
    : process.platform === "win32" ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]]
    : ["xdg-open", [url]];
  // Never pass the URL to a shell or relay command output to the host.
  await promisify(execFile)(cmd, args, { timeout: 15_000, windowsHide: true });
}
