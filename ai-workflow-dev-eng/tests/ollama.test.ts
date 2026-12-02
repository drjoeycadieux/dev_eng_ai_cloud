import test from "node:test";
import assert from "node:assert/strict";
import { OllamaProvider } from "../src/main/providers/ollama";

test("Ollama provider reports a disconnected server without throwing", async () => {
  const provider = new OllamaProvider("http://127.0.0.1:1");
  assert.equal(await provider.status(), false);
});
