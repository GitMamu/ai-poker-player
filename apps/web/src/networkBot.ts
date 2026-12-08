import { createNetworkAgent, loadNetwork, type NetworkFile } from "@ai-poker/agents";
import type { BotInfo } from "./bots.js";

/**
 * The trained network as a bot (roadmap 3.5): the self-play network (3.4), the first bot to beat the Thinker
 * heads-up. Its weights (about 0.45 MB compressed) are a separate file the page downloads only when this bot is
 * first needed, so the site loads no slower for anyone else. A move takes about 0.2 ms, less than the Thinker,
 * so it runs on the page like every other bot, behind the same agent interface; no worker is needed.
 */
export const NETWORK_ID = "network";

/**
 * How the Bots tab lists the neural net before its weights are downloaded: the tools run in a worker that
 * downloads them itself, so the page needs only the name. Playing this listing directly is refused.
 */
export const NETWORK_LISTING: BotInfo = {
  id: NETWORK_ID,
  label: "Neural net",
  description: "A neural network trained by playing millions of hands. The first bot to beat the Thinker heads-up.",
  agent: () => { throw new Error("The neural net is not loaded yet"); }
};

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
  }).catch((error: unknown) => {
    // Forget a failed download, so picking the bot again tries again instead of failing at once.
    loading = null;
    throw error;
  });
  return loading;
}
