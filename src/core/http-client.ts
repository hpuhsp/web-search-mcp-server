import { EnvHttpProxyAgent } from "undici";

const agent = new EnvHttpProxyAgent();

export async function httpFetch(url: string | URL, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    dispatcher: agent,
  } as any);
}
