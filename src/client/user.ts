import type { HttpClient } from "./http.js";
import { user } from "../schemas/user.js";
import { parse } from "./_parse.js";

export const userClient = {
  async info(http: HttpClient) {
    const data = await http.request({ method: "GET", path: "/users/me/" });
    return parse(user, data);
  },

  async byName(http: HttpClient, username: string) {
    const data = await http.request({ method: "GET", path: `/users/${username}/` });
    return parse(user, data);
  },
};
