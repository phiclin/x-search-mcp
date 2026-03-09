#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const XAI_API_BASE = "https://api.x.ai/v1/responses";
const DEFAULT_MODEL = "grok-4-1-fast-reasoning";

function getApiKey(): string {
  const key = process.env.XAI_API_KEY;
  if (!key) {
    throw new Error("XAI_API_KEY environment variable is required");
  }
  return key;
}

interface XAIResponseOutput {
  type: string;
  text?: string;
  content?: Array<{ type: string; text?: string }>;
}

interface XAIResponse {
  id: string;
  output: XAIResponseOutput[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
}

async function callXAISearch(
  query: string,
  tools: Array<Record<string, unknown>>,
  model: string = DEFAULT_MODEL
): Promise<string> {
  const apiKey = getApiKey();

  const body = {
    model,
    input: [{ role: "user", content: query }],
    tools,
  };

  const response = await fetch(XAI_API_BASE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`xAI API error (${response.status}): ${errorText}`);
  }

  const data = (await response.json()) as XAIResponse;

  // Extract text from the response output
  const texts: string[] = [];
  for (const output of data.output) {
    if (output.type === "message" && output.content) {
      for (const block of output.content) {
        if (block.type === "output_text" && block.text) {
          texts.push(block.text);
        }
      }
    }
  }

  if (texts.length === 0) {
    return "No results found.";
  }

  return texts.join("\n\n");
}

// Create MCP server
const server = new McpServer({
  name: "x-search",
  version: "1.0.0",
});

// Tool 1: Search X (Twitter)
server.registerTool(
  "search_x",
  {
    description:
      "Search X (Twitter) for real-time posts, discussions, and trends on any topic. " +
      "Powered by Grok's x_search, returns summarized results with original quotes from users. " +
      "Supports filtering by date range and specific X handles.",
    inputSchema: {
      query: z
        .string()
        .describe(
          "The search query. Can be a topic, keyword, hashtag, or question."
        ),
      from_date: z
        .string()
        .optional()
        .describe("Start date for search range (YYYY-MM-DD format)"),
      to_date: z
        .string()
        .optional()
        .describe("End date for search range (YYYY-MM-DD format)"),
      x_handles: z
        .string()
        .optional()
        .describe(
          "Comma-separated X handles to limit search to (e.g. 'elonmusk,openai'). Max 10."
        ),
    },
  },
  async ({ query, from_date, to_date, x_handles }) => {
    try {
      const tool: Record<string, unknown> = { type: "x_search" };

      if (from_date) tool.from_date = from_date;
      if (to_date) tool.to_date = to_date;
      if (x_handles) {
        const handles = x_handles
          .split(",")
          .map((h) => h.trim())
          .filter(Boolean);
        if (handles.length > 0) {
          tool.allowed_x_handles = handles;
        }
      }

      const result = await callXAISearch(query, [tool]);

      return {
        content: [{ type: "text" as const, text: result }],
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// Tool 2: Search the web via Grok
server.registerTool(
  "search_web_via_grok",
  {
    description:
      "Search the web for real-time information via Grok. " +
      "Returns summarized results from web pages. " +
      "Useful for current events, documentation, news, and general knowledge.",
    inputSchema: {
      query: z.string().describe("The web search query."),
      allowed_domains: z
        .string()
        .optional()
        .describe(
          "Comma-separated domains to restrict search to (e.g. 'github.com,stackoverflow.com'). Max 5."
        ),
    },
  },
  async ({ query, allowed_domains }) => {
    try {
      const tool: Record<string, unknown> = { type: "web_search" };

      if (allowed_domains) {
        const domains = allowed_domains
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean);
        if (domains.length > 0) {
          tool.filters = { allowed_domains: domains };
        }
      }

      const result = await callXAISearch(query, [tool]);

      return {
        content: [{ type: "text" as const, text: result }],
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// Tool 3: Combined search (X + Web)
server.registerTool(
  "search_combined",
  {
    description:
      "Search both X (Twitter) and the web simultaneously for comprehensive results. " +
      "Grok will automatically decide which source to use or combine both. " +
      "Best for getting a complete picture of a topic from social media AND web sources.",
    inputSchema: {
      query: z.string().describe("The search query."),
      from_date: z
        .string()
        .optional()
        .describe("Start date for X search range (YYYY-MM-DD format)"),
      to_date: z
        .string()
        .optional()
        .describe("End date for X search range (YYYY-MM-DD format)"),
    },
  },
  async ({ query, from_date, to_date }) => {
    try {
      const xTool: Record<string, unknown> = { type: "x_search" };
      if (from_date) xTool.from_date = from_date;
      if (to_date) xTool.to_date = to_date;

      const webTool: Record<string, unknown> = { type: "web_search" };

      const result = await callXAISearch(query, [xTool, webTool]);

      return {
        content: [{ type: "text" as const, text: result }],
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error occurred";
      return {
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("x-search MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
