import { Input } from "./ui";

export function ReaderTerminalRouting({ mid, url, onMid, onUrl }) {
  return <>
    <p className="control-reader-connectivity-note">Leave both override fields blank to use the park default.</p>
    <label>Reader MID override<Input required={!!url.trim()} maxLength={120} value={mid} onChange={event => onMid(event.target.value)} /></label>
    <label>Reader Cloud URL override<Input required={!!mid.trim()} type="url" value={url} onChange={event => onUrl(event.target.value)} /></label>
  </>;
}

export function readerRoutingPatch(mode, mid, url, previous = null) {
  if (!mode) return {};
  const terminalMid = mid.trim();
  const terminalCloudUrl = url.trim();
  if (terminalMid === (previous?.terminalMid || "") && terminalCloudUrl === (previous?.terminalCloudUrl || "")) return {};
  return { mode, terminalRouting: terminalMid || terminalCloudUrl ? { terminalMid, terminalCloudUrl } : null };
}
