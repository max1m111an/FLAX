import { createServer } from "vite";
import { libraryServer } from "./library.ts";

const vite = await createServer();
try {
    await vite.listen();
    vite.printUrls();
} catch (error) {
    libraryServer.close();
    throw error;
}
vite.httpServer?.once("close", () => libraryServer.close());
