import { getAppOrigin } from "@/core/config/app";
/** Compare the browser origin with an authoritative origin, including reverse-proxy deployments. */
export function sameApplicationOrigin(request:Request,requireOrigin=false){
 const origin=request.headers.get('origin');if(!origin)return !requireOrigin;
 return origin===new URL(request.url).origin||origin===getAppOrigin();
}
