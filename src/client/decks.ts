import type { HttpClient } from "./http.js";
import { deck, deckBody, deckSearchResponse } from "../schemas/deck.js";
import { parse } from "./_parse.js";

export interface DeckSearchArgs {
  owner?: string;
  format?: number;
  colors?: string;
  commander?: string;
  orderBy?: string;
  descending?: boolean;
  page?: number;
  pageSize?: number;
}

export const decks = {
  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/decks/${id}/` });
    return parse(deck, data);
  },

  async search(http: HttpClient, args: DeckSearchArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/decks/v3/",
      query: {
        owner: args.owner,
        formats: args.format,
        colors: args.colors,
        commanders: args.commander,
        orderBy: args.orderBy,
        descending: args.descending,
        page: args.page,
        pageSize: args.pageSize,
      },
    });
    return parse(deckSearchResponse, data);
  },

  async create(http: HttpClient, body: unknown) {
    const parsed = deckBody.parse(body);
    const data = await http.request({ method: "POST", path: "/decks/", body: parsed });
    return parse(deck, data);
  },

  async update(http: HttpClient, id: string, body: unknown) {
    const parsed = deckBody.partial().parse(body);
    const data = await http.request({ method: "PATCH", path: `/decks/${id}/`, body: parsed });
    return parse(deck, data);
  },

  async remove(http: HttpClient, id: string) {
    await http.request({ method: "DELETE", path: `/decks/${id}/` });
    return { deleted: id };
  },
};
