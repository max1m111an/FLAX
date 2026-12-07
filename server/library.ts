import express from "express";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const directory = process.env.FLAX_LIBRARY_DIR || join(homedir(), ".flax");
mkdirSync(directory, { recursive: true });
const db = new DatabaseSync(join(directory, "projects.sqlite"));
db.exec(`CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, automaton_type TEXT NOT NULL,
    model_data TEXT NOT NULL, updated_at TEXT NOT NULL
)`);
const app = express();
const origins = new Set(["http://localhost:1420", "http://127.0.0.1:1420", "http://tauri.localhost", "https://tauri.localhost", "tauri://localhost"]);
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (req.hostname !== "127.0.0.1" || (origin && !origins.has(origin))) {
        res.sendStatus(403);
        return;
    }
    if (origin) res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Headers", "Content-Type");
    res.set("Access-Control-Allow-Methods", "GET, PUT, PATCH, DELETE, OPTIONS");
    if (req.method === "OPTIONS") res.sendStatus(204);
    else next();
});
app.use(express.json({ limit: "10mb" }));
app.get("/projects", (_req, res) => {
    res.json(db.prepare("SELECT id,name,automaton_type,updated_at FROM projects ORDER BY updated_at DESC").all());
});
app.get("/projects/:id", (req, res) => {
    const row = db.prepare("SELECT * FROM projects WHERE id=?").get(req.params.id);
    if (!row) res.sendStatus(404);
    else res.json({ ...row, model_data: JSON.parse(String(row.model_data)) });
});
app.put("/projects/:id", (req, res) => {
    const { name, automaton_type, model_data } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || !["FA","MEALY"].includes(automaton_type)
        || model_data?.automatonType !== automaton_type || !Array.isArray(model_data.states) || !Array.isArray(model_data.transitions)) {
        res.sendStatus(400);
        return;
    }
    db.prepare(`INSERT INTO projects VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, automaton_type=excluded.automaton_type,model_data=excluded.model_data,updated_at=excluded.updated_at`)
        .run(req.params.id, name.trim(), automaton_type, JSON.stringify(model_data), new Date().toISOString());
    res.sendStatus(204);
});
app.patch("/projects/:id", (req, res) => {
    const name = req.body?.name;
    if (typeof name !== "string" || !name.trim()) return void res.sendStatus(400);
    const result = db.prepare("UPDATE projects SET name=?, updated_at=? WHERE id=?").run(name.trim(), new Date().toISOString(), req.params.id);
    res.sendStatus(result.changes ? 204 : 404);
});
app.delete("/projects/:id", (req, res) => {
    db.prepare("DELETE FROM projects WHERE id=?").run(req.params.id);
    res.sendStatus(204);
});
export const libraryServer = app.listen(Number(process.env.FLAX_LIBRARY_PORT ?? 1422), "127.0.0.1", () => {
    const address = libraryServer.address();
    if (address && typeof address !== "string") process.send?.(address.port);
});
