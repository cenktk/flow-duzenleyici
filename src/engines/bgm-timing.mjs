// A music cue is a position in a particular recording. The fades belong to the
// scene and can survive a track change. Existing projects default to no fades.
export function resolveBgmTiming(timeline, bgmPath, updates = {}, sourceSec = null) {
  const bgmStartSec = updates.bgmStartSec !== undefined ? updates.bgmStartSec
    : bgmPath && bgmPath === timeline?.bgmPath ? timeline.bgmStartSec ?? 0 : 0;
  const bgmFadeSec = updates.bgmFadeSec !== undefined ? updates.bgmFadeSec
    : bgmPath ? timeline?.bgmFadeSec ?? 0 : 0;
  if (![bgmStartSec, bgmFadeSec].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error("配乐入点和淡入淡出时长必须是大于或等于 0 的秒数。");
  }
  if (!bgmPath && (bgmStartSec || bgmFadeSec)) throw new Error("请先挂入配乐，再设置入点和淡入淡出。");
  if (bgmStartSec && sourceSec > 0 && bgmStartSec >= sourceSec) {
    throw new Error(`配乐入点必须早于音轨结尾（${sourceSec.toFixed(2)} 秒）。请调整入点或设为 0。`);
  }
  return { bgmStartSec, bgmFadeSec };
}

// The input loops. Skip the intro only once, then rebuild timestamps from
// sample counts so the first selected sample lines up with the first frame.
// -shortest in the final mux keeps the picture in charge of the total length.
export function bgmFilters(volume, { bgmStartSec, bgmFadeSec }, sceneSec) {
  const filters = [];
  if (bgmStartSec > 0) filters.push(`atrim=start=${bgmStartSec.toFixed(6)}`, "asetpts=N/SR/TB");
  filters.push(`volume=${volume}`);
  if (bgmFadeSec > 0) {
    if (!Number.isFinite(sceneSec) || sceneSec <= 0) {
      throw new Error("无法读取成片时长。请检查 FFprobe 或将配乐淡入淡出设为 0。");
    }
    const fade = Math.min(bgmFadeSec, sceneSec / 2);
    filters.push(`afade=t=in:st=0:d=${fade.toFixed(6)}`,
      `afade=t=out:st=${(sceneSec - fade).toFixed(6)}:d=${fade.toFixed(6)}`);
  }
  return filters.join(",");
}
