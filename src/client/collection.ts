import type { HttpClient } from "./http.js";
import { collectionBody, collectionListResponse } from "../schemas/collection.js";
import { parse } from "./_parse.js";

export interface CollectionListArgs {
  page?: number;
  pageSize?: number;
}

export const collection = {
  async list(http: HttpClient, args: CollectionListArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/collection/",
      query: { page: args.page, pageSize: args.pageSize },
    });
    return parse(collectionListResponse, data);
  },
  async add(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    return http.request({ method: "POST", path: "/collection/", body: parsed });
  },
  async update(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    return http.request({ method: "PATCH", path: "/collection/", body: parsed });
  },
  async remove(http: HttpClient, body: unknown) {
    const parsed = collectionBody.parse(body);
    await http.request({ method: "POST", path: "/collection/delete/", body: parsed });
    return { removed: parsed.length };
  },
};
