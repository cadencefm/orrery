import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sirv from "sirv";

const { values } = parseArgs({
  options: {
    port: { type: "string", default: "8001" },
    base: { type: "string", default: "/" },
  },
});
const port = Number(values.port);
const base = values.base;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Choose a port from 1 to 65535");
if (!/^\/(?:[\w-]+\/)*$/.test(base)) throw Error("Use a path such as /orrery/ for --base");

const serve = sirv(fileURLToPath(new URL("../web/", import.meta.url)), { dev: true });
const server = createServer((request, response) => {
  if (!request.url.startsWith(base)) {
    response.writeHead(404).end();
    return;
  }
  request.url = request.url.slice(base.length - 1);
  serve(request, response);
});

server.listen(port, "127.0.0.1", () => console.log(`Orrery is running at http://localhost:${port}${base}`));
