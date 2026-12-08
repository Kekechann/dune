import http from "node:http";

const targetHost = "127.0.0.1";
const targetPort = 8080;

const server = http.createServer((req, res) => {
  const headers = { ...req.headers, host: `${targetHost}:${targetPort}` };
  const upstream = http.request(
    {
      host: targetHost,
      port: targetPort,
      method: req.method,
      path: req.url,
      headers,
    },
    (pres) => {
      res.writeHead(pres.statusCode ?? 502, pres.headers);
      pres.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (res.headersSent) return;
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "upstream down" }));
  });
  req.pipe(upstream);
});

server.listen(3000, "0.0.0.0");
