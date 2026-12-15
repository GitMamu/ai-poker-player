declare module "*.svg?raw" {
  const svg: string;
  export default svg;
}

declare module "*.jpg" {
  const url: string;
  export default url;
}
