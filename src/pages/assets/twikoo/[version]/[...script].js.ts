import type { APIContext } from "astro";
import { assetResponse, scriptPaths } from "@/utils/twikoo-assets";

export const getStaticPaths = scriptPaths;
export const GET = ({ props }: APIContext) => assetResponse(props.file, "text/javascript");
