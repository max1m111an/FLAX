import { call } from "@/api/call.ts";
import { LoadJFFRequest, LoadJFFResponse, SaveJFFRequest, SaveJFFResponse } from "@/types/api/jff.ts";

export const jffAPI = {
    loadJFF (params: LoadJFFRequest): Promise<LoadJFFResponse> {
        return call("load_file", params);
    },
    saveJFF (params: SaveJFFRequest): Promise<SaveJFFResponse> {
        return call("save_file", params);
    },
};
