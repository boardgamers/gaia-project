declare module "*.jpg?no-inline" {
  const url: string;
  export default url;
}

declare module "*.svg" {
  const url: string;
  export default url;
}

declare module "*.svg?inline" {
  const url: string;
  export default url;
}
