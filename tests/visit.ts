import { request } from "node:http";

/** Sends a request the way a website that points its own address at this computer would. `fetch` can't change the host. */
export function visit(url: string, host: string, method = "GET", body?: string) {
  return new Promise<number | undefined>((resolve, reject) => {
    request(url, { method, headers: { host } }, (response) => {
      response.resume().on("end", () => resolve(response.statusCode));
    }).on("error", reject).end(body);
  });
}
