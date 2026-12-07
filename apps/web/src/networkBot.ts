import { createNetworkAgent, loadNetwork, type NetworkFile } from "@ai-poker/agents";
import type { BotInfo } from "./bots.js";

/**
 * The trained network as a bot (roadmap 3.5): the self-play network (3.4), the first bot to beat the Thinker
 * heads-up. Its weights (about 0.45 MB compressed) are a separate file the page downloads only when this bot is
 * first needed, so the site loads no slower for anyone else. A move takes about 0.2 ms, less than the Thinker,
 * so it runs on the page like every other bot, behind the same agent interface; no worker is needed.
 */
export const NETWORK_ID = "network";

let loading: Promise<BotInfo> | null = null;

export function loadNetworkBot(): Promise<BotInfo> {
  loading ??= import("./models/network.json").then((module) => {
    const file = module.default as unknown as NetworkFile & { source: string };
    return {
      id: NETWORK_ID,
      label: "Neural net",
      description: `A neural network trained by playing millions of hands (${file.source}). The first bot to beat the Thinker heads-up.`,
      agent: createNetworkAgent(loadNetwork(file))
    };
  });
  return loading;
}
