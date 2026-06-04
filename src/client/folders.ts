import type { HttpClient } from "./http.js";
import { folder, folderBody, folderListResponse } from "../schemas/folder.js";
import { parse } from "./_parse.js";

export const folders = {
  async list(http: HttpClient) {
    const data = await http.request({ method: "GET", path: "/decks/folders/" });
    return parse(folderListResponse, data);
  },
  async get(http: HttpClient, id: string) {
    const data = await http.request({ method: "GET", path: `/decks/folders/${id}/` });
    return parse(folder, data);
  },
  async create(http: HttpClient, body: unknown) {
    const parsed = folderBody.parse(body);
    const data = await http.request({ method: "POST", path: "/decks/folders/", body: parsed });
    return parse(folder, data);
  },
  async update(http: HttpClient, id: string, body: unknown) {
    const parsed = folderBody.partial().parse(body);
    const data = await http.request({ method: "PATCH", path: `/decks/folders/${id}/`, body: parsed });
    return parse(folder, data);
  },
  async remove(http: HttpClient, id: string) {
    await http.request({ method: "DELETE", path: `/decks/folders/${id}/` });
    return { deleted: id };
  },
};
