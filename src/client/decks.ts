import type { HttpClient } from "./http.js";
import { deck, deckSearchResponse } from "../schemas/deck.js";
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
};
