import { assetResponse, versionPaths } from "@/utils/twikoo-assets";

export const getStaticPaths = versionPaths;
export const GET = () => assetResponse("twikoo.css", "text/css");
