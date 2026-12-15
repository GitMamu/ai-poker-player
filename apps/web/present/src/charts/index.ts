// The analysis charts from ml/analysis/charts (copied, dark-mode styles removed so they stay light
// on the white slides). Embedded as data URLs, so the one-file deck carries them inside.
import grpo from "./grpo-reward.svg?raw";
import learningCurve from "./learning-curve-chips.svg?raw";
import networks from "./networks.svg?raw";
import pooledGain from "./pooled-gain.svg?raw";
import qrApp from "../images/qr-app.svg?raw";

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const CHARTS = {
  networks: url(networks),
  learningCurve: url(learningCurve),
  pooledGain: url(pooledGain),
  grpo: url(grpo)
};

/** QR code to ai-poker-player.vercel.app (made with a small script, checked with the macOS QR reader). */
export const QR_APP = url(qrApp);
