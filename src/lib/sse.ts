import { Response } from "express";
import logger from "./logger.ts";

export function withSSE(
  res: Response,
  handler: (onChunk: (chunk: string) => void) => Promise<any>
) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  const onChunk = (chunk: string) => {
    res.write(`data: ${JSON.stringify({ type: "chunk", text: chunk })}\n\n`);
  };

  handler(onChunk)
    .then((result) => {
      logger.info("[SSE] Stream ended successfully", { result });
      res.write(`data: ${JSON.stringify({ type: "done", result })}\n\n`);
      res.end();
    })
    .catch((error) => {
      logger.error("[SSE] Stream error", {
        error: error.message,
        stack: error.stack,
      });
      res.write(
        `data: ${JSON.stringify({ type: "error", error: error.message })}\n\n`
      );
      res.end();
    });
}
