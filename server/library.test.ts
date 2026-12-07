import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("SQLite сохраняет оба типа проекта при перезапуске", async () => {
    const directory = mkdtempSync(join(tmpdir(), "flax-library-"));
    const start = () => spawn(process.execPath, ["server/library.ts"], {
        env: { ...process.env, FLAX_LIBRARY_DIR: directory, FLAX_LIBRARY_PORT: "0" },
        stdio: ["ignore", "pipe", "inherit", "ipc"],
    });
    let server = start();
    async function address() {
        const [port] = await once(server, "message");
        return "http://127.0.0.1:" + port + "/projects";
    }
    async function stop() {
        const exited = once(server, "exit");
        server.kill();
        await exited;
    }
    try {
        let url = await address();
        const headers = { "Content-Type": "application/json" };
        for (const type of ["FA", "MEALY"]) {
            const body = JSON.stringify({ name: "Автомат", automaton_type: type,
                model_data: { automatonType: type, states: [], transitions: [] } });
            assert.equal((await fetch(url + "/" + type, { method: "PUT", headers, body })).status, 204);
        }
        await stop();
        server = start();
        url = await address();
        assert.equal((await (await fetch(url)).json()).length, 2);
        for (const type of ["FA", "MEALY"]) {
            const path = url + "/" + type;
            assert.equal((await fetch(path, { method: "PATCH", headers, body: JSON.stringify({name:"Новое имя"}) })).status, 204);
            const project = await (await fetch(path)).json();
            assert.equal(project.name, "Новое имя");
            assert.equal(project.model_data.automatonType, type);
            assert.equal((await fetch(path, { method: "DELETE" })).status, 204);
        }
        assert.equal((await (await fetch(url)).json()).length, 0);
        assert.equal((await fetch(url, {headers: {origin:"https://example.org"}})).status,403);
    } finally {
        await stop();
    }
});
