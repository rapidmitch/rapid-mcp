#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// --- Configuration ---

interface RapidConfig {
  baseUrl: string;
  tenantId: string;
  siteId: string;
  accessToken?: string;
}

function getConfig(): RapidConfig {
  const baseUrl =
    process.env.RAPID_BASE_URL ?? "https://api.rapidplatform.com";
  const tenantId = process.env.RAPID_TENANT_ID ?? "";
  const siteId = process.env.RAPID_SITE_ID ?? "";
  const accessToken = process.env.RAPID_ACCESS_TOKEN;

  if (!tenantId) {
    console.error(
      "Warning: RAPID_TENANT_ID is not set. API calls will likely fail."
    );
  }

  return { baseUrl, tenantId, siteId, accessToken };
}

// --- HTTP Client ---

async function rapidFetch(
  config: RapidConfig,
  path: string,
  options: RequestInit = {}
): Promise<{ status: number; body: unknown }> {
  const url = `${config.baseUrl}/api/rapidplatform/management${path}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (config.accessToken) {
    headers["Authorization"] = `Bearer ${config.accessToken}`;
  }

  if (config.tenantId) {
    headers["X-Tenant-Id"] = config.tenantId;
  }

  if (config.siteId) {
    headers["X-Site-Id"] = config.siteId;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  let body: unknown;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    body = await response.json();
  } else {
    body = await response.text();
  }

  return { status: response.status, body };
}

// --- MCP Server ---

const server = new McpServer({
  name: "rapid-platform",
  version: "1.0.0",
});

const config = getConfig();

// Tool: Get all lists (tables) available in Rapid Platform
server.tool("get_lists", "Get all available lists (tables) in Rapid Platform", {}, async () => {
  const { status, body } = await rapidFetch(config, "/openapi/lists");

  if (status !== 200) {
    return {
      content: [
        {
          type: "text" as const,
          text: `Error fetching lists: HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
        },
      ],
      isError: true,
    };
  }

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(body, null, 2),
      },
    ],
  };
});

// Tool: Get views for a list
server.tool(
  "get_list_views",
  "Get all views available for a specific list (table)",
  {
    listName: z.string().describe("The name of the list to get views for"),
  },
  async ({ listName }) => {
    const { status, body } = await rapidFetch(
      config,
      `/openapi/${encodeURIComponent(listName)}/views`
    );

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error fetching views for '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(body, null, 2),
        },
      ],
    };
  }
);

// Tool: Get schema for a list
server.tool(
  "get_list_schema",
  "Get the schema (fields and their types) for a specific list",
  {
    listName: z.string().describe("The name of the list to get schema for"),
  },
  async ({ listName }) => {
    const { status, body } = await rapidFetch(
      config,
      `/openapi/${encodeURIComponent(listName)}/schema`
    );

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error fetching schema for '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(body, null, 2),
        },
      ],
    };
  }
);

// Tool: Get item schema (single item)
server.tool(
  "get_item_schema",
  "Get the schema for a single item from a specific list",
  {
    listName: z.string().describe("The name of the list to get item schema for"),
  },
  async ({ listName }) => {
    const { status, body } = await rapidFetch(
      config,
      `/openapi/${encodeURIComponent(listName)}/schema/single`
    );

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error fetching item schema for '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(body, null, 2),
        },
      ],
    };
  }
);

// Tool: Get all items from a list
server.tool(
  "get_all_items",
  "Get all items from a specific list, with optional OData filtering, field selection, pagination, and linked entity filtering",
  {
    listName: z.string().describe("The name of the list to get items from"),
    filter: z
      .string()
      .optional()
      .describe("OData filter expression (e.g. \"Status eq 'Active'\")"),
    select: z
      .string()
      .optional()
      .describe(
        "OData select expression - comma-separated field names to return"
      ),
    skip: z
      .string()
      .optional()
      .describe("Number of items to skip (for pagination)"),
    linkedTo: z
      .string()
      .optional()
      .describe(
        "Object reference containing linked entity name and ID to filter by"
      ),
  },
  async ({ listName, filter, select, skip, linkedTo }) => {
    const params = new URLSearchParams();
    if (skip) params.set("$skip", skip);
    if (filter) params.set("$filter", filter);
    if (select) params.set("$select", select);
    if (linkedTo) params.set("linkedTo", linkedTo);

    const query = params.toString();
    const path = `/lists/${encodeURIComponent(listName)}/All/items${query ? `?${query}` : ""}`;
    const { status, body } = await rapidFetch(config, path);

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error fetching items from '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(body, null, 2),
        },
      ],
    };
  }
);

// Tool: Get a single item
server.tool(
  "get_item",
  "Get a specific item by its ID from a list",
  {
    listName: z.string().describe("The name of the list to get the item from"),
    itemId: z.number().int().describe("The numeric ID of the item to get"),
  },
  async ({ listName, itemId }) => {
    const { status, body } = await rapidFetch(
      config,
      `/lists/${encodeURIComponent(listName)}/items/${itemId}`
    );

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error fetching item ${itemId} from '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(body, null, 2),
        },
      ],
    };
  }
);

// Tool: Create an item
server.tool(
  "create_item",
  "Create a new item in a specific list. Use get_item_schema first to discover the available fields.",
  {
    listName: z.string().describe("The name of the list to create the item in"),
    data: z
      .string()
      .describe(
        "JSON string of the item data as key-value pairs. Use get_item_schema to discover available fields. Example: '{\"Title\": \"My Item\", \"Status\": \"Active\"}'"
      ),
  },
  async ({ listName, data }) => {
    let parsedData: unknown;
    try {
      parsedData = JSON.parse(data);
    } catch {
      return {
        content: [{ type: "text" as const, text: "Error: 'data' must be a valid JSON string." }],
        isError: true,
      };
    }

    const { status, body } = await rapidFetch(
      config,
      `/lists/${encodeURIComponent(listName)}/All/items`,
      {
        method: "POST",
        body: JSON.stringify(parsedData),
      }
    );

    if (status !== 201) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error creating item in '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Item created successfully:\n${JSON.stringify(body, null, 2)}`,
        },
      ],
    };
  }
);

// Tool: Update an item
server.tool(
  "update_item",
  "Update an existing item in a specific list. Use get_item_schema first to discover the available fields.",
  {
    listName: z.string().describe("The name of the list containing the item"),
    itemId: z.number().int().describe("The numeric ID of the item to update"),
    data: z
      .string()
      .describe(
        "JSON string of the fields to update as key-value pairs. Use get_item_schema to discover available fields. Example: '{\"Status\": \"Completed\"}'"
      ),
  },
  async ({ listName, itemId, data }) => {
    let parsedData: unknown;
    try {
      parsedData = JSON.parse(data);
    } catch {
      return {
        content: [{ type: "text" as const, text: "Error: 'data' must be a valid JSON string." }],
        isError: true,
      };
    }

    const { status, body } = await rapidFetch(
      config,
      `/lists/${encodeURIComponent(listName)}/items/${itemId}`,
      {
        method: "PUT",
        body: JSON.stringify(parsedData),
      }
    );

    if (status !== 204) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error updating item ${itemId} in '${listName}': HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Item ${itemId} in '${listName}' updated successfully.`,
        },
      ],
    };
  }
);

// Tool: Create a webhook
server.tool(
  "create_webhook",
  "Create a webhook that fires when something happens to items in a Rapid Platform list",
  {
    callbackUrl: z
      .string()
      .url()
      .describe("The URL to call when the webhook fires"),
    listName: z
      .string()
      .describe("The list (table) to watch for changes"),
    trigger: z
      .enum(["Item Created", "Item Updated", "Item Deleted", "Items Deleted"])
      .describe("The type of event that triggers the webhook"),
    conditions: z
      .string()
      .optional()
      .describe(
        "OData query condition that must be true before the webhook fires"
      ),
  },
  async ({ callbackUrl, listName, trigger, conditions }) => {
    const payload: Record<string, unknown> = {
      config: {
        url: callbackUrl,
        list: listName,
        trigger,
        ...(conditions ? { conditions } : {}),
      },
    };

    const { status, body } = await rapidFetch(config, "/hooks", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (status !== 200) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error creating webhook: HTTP ${status}\n${JSON.stringify(body, null, 2)}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Webhook created successfully:\n${JSON.stringify(body, null, 2)}`,
        },
      ],
    };
  }
);

// --- Start ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Rapid Platform MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
