import type { HttpClient } from "./http.js";
import { card, cardSearchResponse } from "../schemas/card.js";
import { parse } from "./_parse.js";

export interface CardSearchArgs {
  name?: string;
  set?: string;
  colors?: string;
  type?: string;
  oracle?: string;
  pageSize?: number;
  page?: number;
}

export const cards = {
  async search(http: HttpClient, args: CardSearchArgs = {}) {
    const data = await http.request({
      method: "GET",
      path: "/cards/v2/",
      query: {
        name: args.name,
        set: args.set,
        colors: args.colors,
        type: args.type,
        oracleText: args.oracle,
        pageSize: args.pageSize,
        page: args.page,
      },
    });
    return parse(cardSearchResponse, data);
  },

  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/cards/v2/${id}/` });
    return parse(card, data);
  },
};
