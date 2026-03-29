#!/usr/bin/env node

// MCP server that exposes two local vision models for OCR + bounding box extraction.
// Protocol: JSON-RPC over stdio (MCP standard)

import { readFileSync } from "fs";
import { createInterface } from "readline";

const OLLAMA_URL = "http://localhost:11434";

const MODELS = {
  qwen3vl: "qwen3-vl:2b",
  lightonocr: "aipib/LightOnOCR-2-1B",
};

// JSON-RPC helpers
let requestId = 0;
function jsonrpcResponse(id, result) {
  return JSON.stringify({ jsonrpc: "2.0", id, result });
}
function jsonrpcError(id, code, message) {
  return JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } });
}

// Call Ollama vision API
async function callOllama(model, imagePath, prompt) {
  const imageData = readFileSync(imagePath);
  const base64 = imageData.toString("base64");

  const start = Date.now();
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: prompt,
          images: [base64],
        },
      ],
      stream: false,
      options: { temperature: 0 },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ollama ${res.status}: ${text}`);
  }

  const data = await res.json();
  const elapsed = Date.now() - start;
  return {
    response: data.message?.content || "",
    model,
    elapsed_ms: elapsed,
    eval_count: data.eval_count || null,
    prompt_eval_count: data.prompt_eval_count || null,
  };
}

// Tool definitions
const TOOLS = [
  {
    name: "ocr_bounding_boxes_qwen",
    description:
      "Extract text regions with bounding box coordinates from a page image using Qwen3-VL 4B. Returns paragraph-level bounding boxes in JSON. Use for textbook page layout extraction.",
    inputSchema: {
      type: "object",
      properties: {
        image_path: {
          type: "string",
          description: "Absolute path to the page image (PNG)",
        },
        prompt: {
          type: "string",
          description:
            'Custom prompt. Defaults to extracting paragraph bounding boxes as JSON.',
        },
      },
      required: ["image_path"],
    },
  },
  {
    name: "ocr_bounding_boxes_lightonocr",
    description:
      "Extract text regions with bounding box coordinates from a page image using LightOnOCR-2-1B. Returns paragraph-level bounding boxes in JSON. Use for textbook page layout extraction.",
    inputSchema: {
      type: "object",
      properties: {
        image_path: {
          type: "string",
          description: "Absolute path to the page image (PNG)",
        },
        prompt: {
          type: "string",
          description:
            'Custom prompt. Defaults to extracting paragraph bounding boxes as JSON.',
        },
      },
      required: ["image_path"],
    },
  },
  {
    name: "ocr_compare",
    description:
      "Run BOTH vision models on the same image and compare their speed and output. Great for benchmarking.",
    inputSchema: {
      type: "object",
      properties: {
        image_path: {
          type: "string",
          description: "Absolute path to the page image (PNG)",
        },
        prompt: {
          type: "string",
          description: "Custom prompt for both models.",
        },
      },
      required: ["image_path"],
    },
  },
];

const DEFAULT_PROMPT = `Look at this textbook page image. For each paragraph of text, return a JSON array of objects with:
- "text_start": the first 6-8 words of the paragraph
- "y": top y-coordinate in pixels from top of image
- "y2": bottom y-coordinate in pixels from top of image
- "x": left x-coordinate in pixels
- "x2": right x-coordinate in pixels

The image is 1275px wide and 1650px tall. Return ONLY valid JSON, no other text.`;

// Handle tool calls
async function handleToolCall(name, args) {
  const prompt = args.prompt || DEFAULT_PROMPT;
  const imagePath = args.image_path;

  if (name === "ocr_bounding_boxes_qwen") {
    const result = await callOllama(MODELS.qwen3vl, imagePath, prompt);
    return [{ type: "text", text: JSON.stringify(result, null, 2) }];
  }

  if (name === "ocr_bounding_boxes_lightonocr") {
    const result = await callOllama(MODELS.lightonocr, imagePath, prompt);
    return [{ type: "text", text: JSON.stringify(result, null, 2) }];
  }

  if (name === "ocr_compare") {
    const [qwen, light] = await Promise.all([
      callOllama(MODELS.qwen3vl, imagePath, prompt).catch((e) => ({
        response: `ERROR: ${e.message}`,
        model: MODELS.qwen3vl,
        elapsed_ms: 0,
      })),
      callOllama(MODELS.lightonocr, imagePath, prompt).catch((e) => ({
        response: `ERROR: ${e.message}`,
        model: MODELS.lightonocr,
        elapsed_ms: 0,
      })),
    ]);
    return [
      {
        type: "text",
        text: JSON.stringify(
          {
            qwen3vl: qwen,
            lightonocr: light,
            speed_comparison: `Qwen3-VL: ${qwen.elapsed_ms}ms | LightOnOCR: ${light.elapsed_ms}ms | Winner: ${qwen.elapsed_ms < light.elapsed_ms ? "Qwen3-VL" : "LightOnOCR"} by ${Math.abs(qwen.elapsed_ms - light.elapsed_ms)}ms`,
          },
          null,
          2
        ),
      },
    ];
  }

  return [{ type: "text", text: `Unknown tool: ${name}` }];
}

// MCP stdio transport
const rl = createInterface({ input: process.stdin, terminal: false });

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

rl.on("line", async (line) => {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }

  const { id, method, params } = req;

  if (method === "initialize") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "ollama-vision", version: "1.0.0" },
      },
    });
  } else if (method === "notifications/initialized") {
    // no response needed
  } else if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
  } else if (method === "tools/call") {
    try {
      const content = await handleToolCall(params.name, params.arguments);
      send({ jsonrpc: "2.0", id, result: { content } });
    } catch (e) {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: `Error: ${e.message}` }],
          isError: true,
        },
      });
    }
  } else {
    send(jsonrpcError(id, -32601, `Unknown method: ${method}`));
  }
});
