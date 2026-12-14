/**
 * Incremental parser of a text/event-stream body. `feed` receives the decoded text as it arrives (cut anywhere) and
 * calls onEvent({ type, data }) for each complete event; comment lines (": ping") are ignored.
 */
export function createSseParser(onEvent) {
  let buffer = "";
  let type = "";
  let data = [];

  const handleLine = (line) => {
    if (line === "") {
      if (data.length > 0) onEvent({ type: type || "message", data: data.join("\n") });
      type = "";
      data = [];
      return;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") type = value;
    else if (field === "data") data.push(value);
  };

  return {
    feed(text) {
      buffer += text;
      const lines = buffer.split("\n");
      buffer = lines.pop(); // the last line is not finished yet
      for (const line of lines) handleLine(line.replace(/\r$/, ""));
    },
  };
}

/** Delay before reconnecting: 1s, then 2s, 4s, ... up to 30s while the connection keeps failing. */
export const reconnectDelay = (failures) => Math.min(30_000, 1000 * 2 ** Math.max(0, failures - 1));
