// Test-Postkasten für lokale Tests (NICHT für den echten Betrieb).
// Nimmt E-Mails per SMTP an (Port 2525) und zeigt sie per HTTP (Port 2526):
//   GET /mails?to=<adresse>  → Liste der E-Mails an diese Adresse (neueste zuletzt)
//   DELETE /mails            → Postkasten leeren
// Supabase (lokal) schickt Bestätigungs- und Passwort-Codes hierher, damit die
// automatischen Tests echte Codes aus echten E-Mails lesen können.
import net from "node:net";
import http from "node:http";

const SMTP_PORT = Number(process.env.SMTP_PORT || 2525);
const HTTP_PORT = Number(process.env.HTTP_PORT || 2526);
const mails = [];

// Quoted-Printable (=XX und weiche Zeilenumbrüche) für lesbaren Text auflösen
function decodeQP(s) {
  return s.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}
function decodeBody(raw) {
  const [head, ...rest] = raw.split(/\r?\n\r?\n/);
  let body = rest.join("\n\n");
  if (/content-transfer-encoding:\s*base64/i.test(head)) {
    try {
      body = Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
    } catch {
      /* unverändert lassen */
    }
  } else if (/quoted-printable/i.test(head)) body = Buffer.from(decodeQP(body), "latin1").toString("utf8");
  return { head, body };
}

const smtp = net.createServer((sock) => {
  let from = "";
  let to = [];
  let inData = false;
  let data = "";
  let buf = "";
  sock.setEncoding("utf8");
  const say = (line) => sock.write(line + "\r\n");
  say("220 fame-test-postkasten ESMTP");
  sock.on("data", (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 2);
      if (inData) {
        if (line === ".") {
          inData = false;
          const { head, body } = decodeBody(data);
          const subject = (head.match(/^subject:\s*(.*)$/im) || [])[1] || "";
          mails.push({ from, to, subject, body, at: Date.now() });
          data = "";
          say("250 OK");
        } else data += (line.startsWith("..") ? line.slice(1) : line) + "\r\n";
        continue;
      }
      const cmd = line.slice(0, 4).toUpperCase();
      if (cmd === "EHLO") {
        // Kein AUTH anbieten: Der Supabase-Mailer meldet sich dann nicht an (Anmeldung ohne TLS lehnt er ab)
        sock.write("250-fame-test\r\n250 8BITMIME\r\n");
      } else if (cmd === "HELO") say("250 fame-test");
      else if (cmd === "AUTH") {
        // Jede Anmeldung akzeptieren (nur lokaler Test)
        if (/^AUTH LOGIN/i.test(line) && !line.split(" ")[2]) say("334 VXNlcm5hbWU6");
        else say("235 OK");
      } else if (cmd === "MAIL") {
        from = (line.match(/<([^>]*)>/) || [])[1] || "";
        to = [];
        say("250 OK");
      } else if (cmd === "RCPT") {
        to.push(((line.match(/<([^>]*)>/) || [])[1] || "").toLowerCase());
        say("250 OK");
      } else if (cmd === "DATA") {
        inData = true;
        say("354 Ende mit <CRLF>.<CRLF>");
      } else if (cmd === "QUIT") {
        say("221 Tschüss");
        sock.end();
      } else if (cmd === "RSET" || cmd === "NOOP") say("250 OK");
      else if (/^[A-Za-z0-9+/=]+$/.test(line)) say(line.length > 20 ? "235 OK" : "334 UGFzc3dvcmQ6");
      else say("250 OK");
    }
  });
  sock.on("error", () => {});
});

const api = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "DELETE") {
    mails.length = 0;
    res.writeHead(204).end();
    return;
  }
  const to = (url.searchParams.get("to") || "").toLowerCase();
  const list = to ? mails.filter((m) => m.to.includes(to)) : mails;
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(list));
});

smtp.listen(SMTP_PORT, "0.0.0.0", () => console.log(`Test-Postkasten SMTP auf Port ${SMTP_PORT}`));
api.listen(HTTP_PORT, "127.0.0.1", () => console.log(`Test-Postkasten HTTP auf Port ${HTTP_PORT}`));
