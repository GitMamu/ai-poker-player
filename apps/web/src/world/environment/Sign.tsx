import { Text } from "@react-three/drei";
import type { ComponentProps } from "react";
import bungee from "@fontsource/bungee/files/bungee-latin-400-normal.woff?url";

/** Chunky 3D-lettered sign text in the city's display face (served locally, no font CDN). */
export const SIGN_FONT = bungee;

type TextProps = ComponentProps<typeof Text>;

export function Sign({ children, glow = 0, color = "#fff4dc", ...props }: TextProps & { glow?: number; color?: string }) {
  return (
    <Text font={SIGN_FONT} anchorX="center" anchorY="middle" color={color} outlineColor="#1b1530" {...props}>
      {children}
      <meshStandardMaterial attach="material" color={color} emissive={color} emissiveIntensity={glow} roughness={0.5} toneMapped={glow === 0} />
    </Text>
  );
}
